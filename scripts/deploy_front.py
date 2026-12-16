# /// script
# requires-python = ">=3.10"
# ///
"""Construit le front et le met en ligne (S3 + CloudFront).

Usage, depuis la racine du dépôt, après un `sam deploy` :

    uv run scripts/deploy_front.py

1. lit les sorties de la stack (URL WebSocket, Cognito, bucket, distribution) ;
2. construit le front avec ces valeurs (`npm run build`) ;
3. envoie `frontend/dist/` dans le bucket :
   - `assets/` (noms avec empreinte, ex. index-CAyDQ0Yt.js) : mis en cache un an ;
   - le reste (index.html…) : `no-cache`, pour que chaque déploiement soit visible tout de suite ;
4. invalide `/index.html` dans CloudFront (1 000 chemins gratuits par mois, on en utilise 1).

Avec `--local`, rien n'est mis en ligne : le script écrit seulement `frontend/.env.local`,
pour lancer le front en développement (`npm run dev`) sur le vrai back.

Aucune dépendance : seulement la bibliothèque standard, `aws` et `npm`.
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

STACK = "hodhod"
PROFILE = os.environ.get("AWS_PROFILE", "hodhod")
# Région du projet, quelle que soit celle du profil AWS utilisé.
os.environ["AWS_REGION"] = os.environ["AWS_DEFAULT_REGION"] = "eu-north-1"
ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
DIST = FRONTEND / "dist"


def run(*args: str, env: dict[str, str] | None = None, cwd: Path | None = None) -> str:
    """Lance une commande, affiche-la, et s'arrête si elle échoue."""
    exe = shutil.which(args[0])  # trouve npm.cmd / aws.exe sous Windows
    if exe is None:
        sys.exit(f"Commande introuvable : {args[0]}")
    print("→", " ".join(args), flush=True)
    result = subprocess.run([exe, *args[1:]], env=env, cwd=cwd, text=True, capture_output=True, check=False)
    if result.returncode != 0:
        sys.exit(result.stderr or result.stdout)
    return result.stdout


def stack_outputs() -> dict[str, str]:
    raw = run(
        "aws", "cloudformation", "describe-stacks",
        "--stack-name", STACK, "--profile", PROFILE, "--output", "json",
    )
    stack = json.loads(raw)["Stacks"][0]
    return {o["OutputKey"]: o["OutputValue"] for o in stack.get("Outputs", [])}


def main() -> None:
    outputs = stack_outputs()
    needed = [
        "WebSocketUrl", "ActivityUrl", "UserPoolId", "UserPoolClientId", "FrontendBucketName", "FrontendDistributionId",
    ]
    missing = [key for key in needed if key not in outputs]
    if missing:
        sys.exit(f"Sorties absentes de la stack (sam deploy à jour ?) : {', '.join(missing)}")

    # Ex. "eu-north-1_AbCdEf" -> région "eu-north-1"
    region = outputs["UserPoolId"].split("_")[0]
    bucket = outputs["FrontendBucketName"]

    settings = {
        "VITE_WS_URL": outputs["WebSocketUrl"],
        "VITE_ACTIVITY_URL": outputs["ActivityUrl"],
        "VITE_COGNITO_REGION": region,
        "VITE_COGNITO_CLIENT_ID": outputs["UserPoolClientId"],
    }
    if "--local" in sys.argv[1:]:
        target = FRONTEND / ".env.local"
        target.write_text("".join(f"{key}={value}\n" for key, value in settings.items()), encoding="utf-8")
        print(f"\nÉcrit : {target}")
        return

    # 1. Construire le front avec les valeurs de la stack (et non celles de .env.local).
    env = {**os.environ, **settings}
    if not (FRONTEND / "node_modules").exists():
        run("npm", "ci", cwd=FRONTEND)
    run("npm", "run", "build", env=env, cwd=FRONTEND)

    # 2. Envoyer les fichiers. --delete retire du bucket ce qui n'est plus dans dist/.
    run(
        "aws", "s3", "sync", str(DIST / "assets"), f"s3://{bucket}/assets",
        "--delete", "--cache-control", "public,max-age=31536000,immutable", "--profile", PROFILE,
    )
    run(
        "aws", "s3", "sync", str(DIST), f"s3://{bucket}",
        "--delete", "--exclude", "assets/*", "--cache-control", "no-cache", "--profile", PROFILE,
    )

    # 3. Forcer CloudFront à relire index.html.
    run(
        "aws", "cloudfront", "create-invalidation",
        "--distribution-id", outputs["FrontendDistributionId"], "--paths", "/index.html",
        "--profile", PROFILE,
    )

    print(f"\nEn ligne : {outputs['FrontendUrl']}")


if __name__ == "__main__":
    main()
