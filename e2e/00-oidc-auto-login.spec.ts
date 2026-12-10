import { expect, test, type Page } from "@playwright/test";

const organizationSignIn = /Connexion avec mon organisation/;
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Alex Example",
  email: "alex@example.test",
  locale: "fr",
};

/** The browser journey uses the real production UI, without an external IdP
 * or accounts in the database shared by the nominal E2E journeys. */
async function authentication(page: Page, autoLogin?: boolean) {
  const state = { signedIn: false, needsSetup: false, starts: 0, user };
  await page.route("**/api/auth/status", (route) =>
    route.fulfill({
      json: {
        needsSetup: state.needsSetup,
        user: state.signedIn ? state.user : null,
        aiEnabled: false,
        oidcEnabled: true,
        ...(autoLogin === undefined ? {} : { oidcAutoLogin: autoLogin }),
        passwordResetEnabled: true,
        signupEnabled: true,
      },
    }),
  );
  await page.route("**/api/auth/oidc/start", (route) => {
    state.starts++;
    return route.fulfill({
      status: 503,
      json: {
        code: "OIDC_UNAVAILABLE",
        error: "Identity provider unavailable",
      },
    });
  });
  await page.route("**/api/auth/logout", (route) => {
    state.signedIn = false;
    return route.fulfill({ json: { ok: true } });
  });
  return state;
}

test("automatic organization sign-in tries once, keeps local access and allows an explicit retry", async ({
  page,
}) => {
  const state = await authentication(page, true);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.unroute("**/api/auth/oidc/start");
  await page.route("**/api/auth/oidc/start", async (route) => {
    state.starts++;
    await pending;
    await route.fulfill({
      status: 503,
      json: {
        code: "OIDC_UNAVAILABLE",
        error: "Identity provider unavailable",
      },
    });
  });
  await page.goto("/");
  await expect.poll(() => state.starts).toBe(1);
  try {
    await expect(page.locator("input[name=password]")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator("input[name=password]")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: organizationSignIn }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(state.starts).toBe(1);
  await page.getByRole("button", { name: organizationSignIn }).click();
  await expect.poll(() => state.starts).toBe(2);
  await expect(page.getByRole("alert")).toBeVisible();
  await page.goto("/?authError=OIDC_FAILED");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(state.starts).toBe(2);
  await page.getByRole("button", { name: "Mot de passe oublié ?" }).click();
  await expect(
    page.getByRole("button", { name: "Envoyer un lien de récupération" }),
  ).toBeVisible();
});

test("an older server and the local sign-in escape hatch never start automatically", async ({
  page,
}) => {
  const state = await authentication(page);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: organizationSignIn }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(state.starts).toBe(0);
  await page.unroute("**/api/auth/status");
  await page.route("**/api/auth/status", (route) =>
    route.fulfill({
      json: {
        needsSetup: false,
        user: null,
        aiEnabled: false,
        oidcEnabled: true,
        oidcAutoLogin: true,
      },
    }),
  );
  await page.goto("/?auth=local");
  await expect(page.locator("input[name=password]")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(state.starts).toBe(0);
});

test("setup, invitations, recovery and public links keep their existing journeys", async ({
  page,
}) => {
  const state = await authentication(page, true);
  state.needsSetup = true;
  await page.goto("/");
  await expect(page.getByText("Créons votre espace.")).toBeVisible();
  state.needsSetup = false;
  for (const [path, selector] of [
    ["/join/example", ".auth-page input[name=name]"],
    ["/recover/example", ".auth-page h1"],
    ["/s/example", ".public-page"],
    ["/f/example", ".public-form-page"],
  ]) {
    await page.goto(path);
    await expect(page.locator(selector)).toBeVisible();
  }
  expect(state.starts).toBe(0);
});

test("the greeting shows a first name when the organizational account has only a name-based email", async ({
  page,
}) => {
  const state = await authentication(page, true);
  const email = "alex-lee.example@example.test";
  state.user = { ...user, email, name: email };
  state.signedIn = true;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Bonjour Alex-Lee 👋",
  );
});

test("explicit logout stays signed out after a reload", async ({ page }) => {
  const state = await authentication(page, true);
  state.signedIn = true;
  await page.goto("/account/security");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.locator("input[name=password]")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: organizationSignIn }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(state.starts).toBe(0);
});

test("organization sign-in restores the dashboard workspace before its first authenticated render", async ({
  page,
  baseURL,
}) => {
  const state = await authentication(page, true);
  const root = `${baseURL!.replace("127.0.0.1", "localhost")}/meetloom/`;
  const target = `${root}?workspace=personal`;
  await page.addInitScript((userId) => {
    localStorage.setItem(`meetloom.workspace.${userId}`, "all");
    const paints: string[] = [];
    Object.assign(window, { oidcWorkspacePaints: paints });
    new MutationObserver(() => {
      const selector = document.querySelector<HTMLSelectElement>(
        "#workspace-switcher",
      );
      if (selector) paints.push(selector.value);
    }).observe(document, { childList: true, subtree: true, attributes: true });
  }, user.id);
  await page.route("**/api/sessions", (route) =>
    route.fulfill({ json: { sessions: [] } }),
  );
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({ json: { workspaces: [] } }),
  );
  await page.route("**/api/folders*", (route) =>
    route.fulfill({ json: { version: 0, folders: [], editable: false } }),
  );
  await page.unroute("**/api/auth/oidc/start");
  await page.route("**/api/auth/oidc/start", (route) => {
    state.starts++;
    return route.fulfill({
      json: { url: "https://identity.example.test/authorize" },
    });
  });
  await page.route("https://identity.example.test/authorize", (route) => {
    state.signedIn = true;
    return route.fulfill({
      status: 302,
      headers: { location: root },
      body: "",
    });
  });
  await page.goto(target);
  await expect(page.locator("#workspace-switcher")).toHaveValue("personal");
  await expect(page).toHaveURL(target);
  const paints = await page.evaluate(
    () =>
      (window as unknown as { oidcWorkspacePaints: string[] })
        .oidcWorkspacePaints,
  );
  expect(paints.length).toBeGreaterThan(0);
  expect(paints.every((scope) => scope === "personal")).toBe(true);
  expect(state.starts).toBe(1);
});

for (const proxy of [false, true]) {
  test(`organization sign-in restores a deep link ${proxy ? "under a proxy prefix" : "at the native URL"}`, async ({
    page,
    baseURL,
  }) => {
    const state = await authentication(page, true);
    const root = proxy
      ? `${baseURL!.replace("127.0.0.1", "localhost")}/meetloom/`
      : `${baseURL}/`;
    const target = `${root}account/security?section=password#details`;
    await page.unroute("**/api/auth/oidc/start");
    await page.route("**/api/auth/oidc/start", (route) => {
      state.starts++;
      return route.fulfill({
        json: { url: "https://identity.example.test/authorize" },
      });
    });
    await page.route("https://identity.example.test/authorize", (route) => {
      state.signedIn = true;
      return route.fulfill({
        status: 302,
        headers: { location: root },
        body: "",
      });
    });
    await page.goto(target);
    await expect(page).toHaveURL(target);
    await expect(
      page.getByRole("button", { name: "Se déconnecter" }),
    ).toBeVisible();
    expect(state.starts).toBe(1);
  });
}
