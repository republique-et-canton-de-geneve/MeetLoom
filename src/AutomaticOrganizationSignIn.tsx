import { useEffect, useRef } from "react";
import { useI18n } from "./i18n";
import { Loading } from "./ui";
import {
  beginOidcSignIn,
  oidcSignInUrl,
  rememberOidcReturn,
} from "./oidc-sign-in";

/** Keep the local form unmounted until a failed automatic attempt needs it.
 * Share the pending request across effect replay, never its state/PKCE flow. */
export default function AutomaticOrganizationSignIn({
  onFailure,
}: {
  onFailure: (message: string) => void;
}) {
  const { t } = useI18n();
  const pending = useRef<Promise<string> | null>(null);
  const invalidProvider = t(
    "Adresse du fournisseur invalide.",
    "Invalid identity provider address.",
  );
  useEffect(() => {
    let active = true;
    pending.current ??= beginOidcSignIn(true)
      ? oidcSignInUrl(invalidProvider)
      : Promise.reject(new Error(""));
    void pending.current
      .then((url) => {
        if (!active) return;
        rememberOidcReturn();
        location.assign(url);
      })
      .catch((cause: unknown) => {
        if (active) onFailure(cause instanceof Error ? cause.message : "");
      });
    return () => {
      active = false;
    };
  }, [invalidProvider, onFailure]);
  return <Loading />;
}
