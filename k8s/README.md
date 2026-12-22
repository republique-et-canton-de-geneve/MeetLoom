# OpenShift installation

Generic manifests for MeetLoom and its PostgreSQL database. You install and update them yourself: no GitHub workflow has access to a cluster.

Manifests are independent of any organization. The namespaces below are configurable examples, not values imposed by the overlays.

| Environment | Namespace       | Overlay                    |
| ----------- | --------------- | -------------------------- |
| Development | `meetloom-dev`  | `k8s/overlays/development` |
| Production  | `meetloom-prod` | `k8s/overlays/production`  |

All application resources are named `meetloom` or prefixed with `meetloom-`, with their own selectors, secrets, and PVC, so they can share a namespace with other applications. The installer neither creates nor deletes namespaces.

Signed in through `oc login`, install one environment. Replace `X.Y.Z` with a version and `your-account/meetloom` with its image repository, both named in the `meetloom-image.json` file of each [release](https://github.com/republique-et-canton-de-geneve/MeetLoom/releases):

```powershell
pwsh ./scripts/deploy-openshift.ps1 -Environment development -Project meetloom-dev -Image docker.io/your-account/meetloom:X.Y.Z
pwsh ./scripts/deploy-openshift.ps1 -Environment production -Project meetloom-prod -Image docker.io/your-account/meetloom:X.Y.Z
```

Or with Bash:

```bash
bash scripts/deploy-openshift.sh development docker.io/your-account/meetloom:X.Y.Z
MEETLOOM_NAMESPACE=my-project bash scripts/deploy-openshift.sh production docker.io/your-account/meetloom:X.Y.Z
```

Create the project first with `oc new-project` if needed. The image written in the manifests, `your-account/meetloom:0.1.0`, is a marker that the installer replaces: leave it as it is.

Environment Secrets and the ConfigMap are created only when absent, outside Kustomization, and then preserved during updates. An existing PVC without its database Secret causes installation to fail: no new password is generated for existing data.

To update, rerun the installer with the new image. When a release does not change the manifests, you can also change only the `app` container image in the `meetloom` Deployment through the console, or run:

```bash
oc -n meetloom-dev set image deployment/meetloom app=docker.io/your-account/meetloom:X.Y.Z
oc -n meetloom-dev rollout status deployment/meetloom
```

After validation in development, repeat with `-n meetloom-prod`. This changes neither secrets nor data. Rollback uses the same command with the previous version, subject to schema compatibility.

The [complete guide](../docs/deployment.md) covers GitHub secrets, the first account, publication, upgrades, PostgreSQL/LLM variants, and internal registries. The [operations guide](../docs/operations.md) covers backups and diagnostics.
