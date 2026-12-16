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
    needed = ["WebSocketUrl", "UserPoolId", "UserPoolClientId", "FrontendBucketName", "FrontendDistributionId"]
    missing = [key for key in needed if key not in outputs]
    if missing:
        sys.exit(f"Sorties absentes de la stack (sam deploy à jour ?) : {', '.join(missing)}")

    # Ex. "eu-north-1_AbCdEf" -> région "eu-north-1"
    region = outputs["UserPoolId"].split("_")[0]
    bucket = outputs["FrontendBucketName"]

    # 1. Construire le front avec les valeurs de la stack (et non celles de .env.local).
    env = {
        **os.environ,
        "VITE_WS_URL": outputs["WebSocketUrl"],
        "VITE_COGNITO_REGION": region,
        "VITE_COGNITO_USER_POOL_ID": outputs["UserPoolId"],
        "VITE_COGNITO_CLIENT_ID": outputs["UserPoolClientId"],
    }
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
