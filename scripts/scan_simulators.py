#!/usr/bin/env python3
"""
Varrimento automático de simuladores HTML em simuladores/<uc>/<teste>/*.html
e sincronização com os ficheiros JSON em data/<uc>.json.
"""

import html
import json
import re
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SIMULADORES_DIR = ROOT_DIR / "simuladores"
DATA_DIR = ROOT_DIR / "data"


def format_teste(folder_name: str) -> str:
    """Converte nomes como 'teste2' ou 'teste_3' em 'Teste 2' ou 'Teste 3'."""
    match = re.match(r"^teste[_\-\s]*(\d+)$", folder_name.strip(), re.IGNORECASE)
    if match:
        return f"Teste {match.group(1)}"
    clean = re.sub(r"[_\-]+", " ", folder_name).strip()
    return clean.title() if clean else "Geral"


def infer_tipo(filename: str, titulo: str) -> str:
    """Infere o tipo de simulador a partir do nome do ficheiro e do título."""
    texto = f"{filename} {titulo}".lower()
    if "exame" in texto or "final" in texto:
        return "Exame"
    if "master" in texto or "oficial" in texto or "banco" in texto:
        return "Banco Oficial"
    return "Treino"


def make_slug(text: str) -> str:
    """Gera um identificador seguro em minúsculas com hífenes."""
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or "simulador"


def extract_metadata(html_path: Path, uc: str, teste_folder: str) -> dict:
    """Extrai metadados de um ficheiro HTML de simulador usando apenas regex."""
    content = html_path.read_text(encoding="utf-8", errors="ignore")

    # Título
    title_match = re.search(r"<title[^>]*>(.*?)</title>", content, re.IGNORECASE | re.DOTALL)
    if title_match:
        titulo = html.unescape(re.sub(r"\s+", " ", title_match.group(1)).strip())
    else:
        titulo = html_path.stem.replace("_", " ").replace("-", " ").strip()

    # storageKey
    storage_key = ""
    sk_match = re.search(r'STORAGE_KEY\s*=\s*["\']([^"\']+)["\']', content)
    if sk_match:
        storage_key = sk_match.group(1).strip()
    else:
        get_items = re.findall(r'localStorage\.getItem\(\s*["\']([^"\']+)["\']\s*\)', content)
        for candidate in get_items:
            if candidate != "moodle_sim_dark_mode" and not candidate.endswith("_stats"):
                storage_key = candidate
                break

    if not storage_key:
        storage_key = f"sim_{make_slug(uc)}_{make_slug(html_path.stem)}"

    # numPerguntas
    num_perguntas = 0
    qtd_match = re.search(r"QTD_EXAME\s*=\s*(\d+)", content)
    if qtd_match:
        num_perguntas = int(qtd_match.group(1))
    else:
        total_match = re.search(r"totalPerguntas\s*=\s*(\d+)", content)
        if total_match:
            num_perguntas = int(total_match.group(1))
        else:
            ans_matches = re.findall(r'(?:"ans"|"correct")\s*:', content)
            num_perguntas = len(ans_matches)

    suporta_dark_mode = "moodle_sim_dark_mode" in content
    teste = format_teste(teste_folder)
    tipo = infer_tipo(html_path.stem, titulo)
    rel_path = html_path.relative_to(ROOT_DIR).as_posix()

    return {
        "id": f"{make_slug(uc)}-{make_slug(teste_folder)}-{make_slug(html_path.stem)}",
        "titulo": titulo,
        "teste": teste,
        "unidades": "",
        "tipo": tipo,
        "autor": "",
        "numPerguntas": num_perguntas,
        "caminho": rel_path,
        "storageKey": storage_key,
        "suportaDarkMode": suporta_dark_mode,
    }


def ensure_unique_id(base_id: str, used_ids: set[str]) -> str:
    """Garante unicidade de ID dentro do ficheiro JSON."""
    candidate = base_id
    counter = 2
    while candidate in used_ids:
        candidate = f"{base_id}-{counter}"
        counter += 1
    used_ids.add(candidate)
    return candidate


def scan_uc(uc_dir: Path) -> None:
    """Processa todos os simuladores de uma cadeira e atualiza data/<uc>.json."""
    uc = uc_dir.name
    json_path = DATA_DIR / f"{uc}.json"

    existing_entries: list[dict] = []
    if json_path.exists():
        try:
            loaded = json.loads(json_path.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                existing_entries = loaded
        except json.JSONDecodeError as exc:
            print(f"[AVISO] {json_path} tem JSON inválido ({exc}). Será ignorado.")

    existing_by_path = {
        entry["caminho"]: entry
        for entry in existing_entries
        if isinstance(entry, dict) and "caminho" in entry
    }

    html_files = sorted(uc_dir.glob("*/*.html"))
    found_paths = {p.relative_to(ROOT_DIR).as_posix() for p in html_files}

    merged: list[dict] = []
    used_ids: set[str] = set()
    added = 0
    kept = 0
    removed = 0

    for entry in existing_entries:
        if not isinstance(entry, dict):
            continue
        caminho = entry.get("caminho")
        if caminho not in found_paths:
            removed += 1

    for html_path in html_files:
        rel_path = html_path.relative_to(ROOT_DIR).as_posix()
        teste_folder = html_path.parent.name
        scanned = extract_metadata(html_path, uc, teste_folder)

        if rel_path in existing_by_path:
            prev = dict(existing_by_path[rel_path])
            # Preserva campos editados manualmente; atualiza técnicos se faltarem
            prev["id"] = ensure_unique_id(prev.get("id") or scanned["id"], used_ids)
            if not prev.get("titulo"):
                prev["titulo"] = scanned["titulo"]
            if not prev.get("teste"):
                prev["teste"] = scanned["teste"]
            if "unidades" not in prev:
                prev["unidades"] = scanned["unidades"]
            if not prev.get("tipo"):
                prev["tipo"] = scanned["tipo"]
            if "autor" not in prev:
                prev["autor"] = scanned["autor"]
            if not prev.get("numPerguntas"):
                prev["numPerguntas"] = scanned["numPerguntas"]
            if not prev.get("storageKey"):
                prev["storageKey"] = scanned["storageKey"]
            if "suportaDarkMode" not in prev:
                prev["suportaDarkMode"] = scanned["suportaDarkMode"]
            merged.append(prev)
            kept += 1
        else:
            scanned["id"] = ensure_unique_id(scanned["id"], used_ids)
            merged.append(scanned)
            added += 1

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(merged, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"[{uc}] Adicionados: {added} | Mantidos: {kept} | Removidos: {removed} -> {json_path.relative_to(ROOT_DIR)}")


def main() -> None:
    if not SIMULADORES_DIR.exists():
        print("Pasta 'simuladores/' não encontrada. Nada a fazer.")
        return

    uc_dirs = sorted(p for p in SIMULADORES_DIR.iterdir() if p.is_dir())
    if not uc_dirs:
        print("Nenhuma subpasta de cadeira encontrada em 'simuladores/'.")
        return

    for uc_dir in uc_dirs:
        scan_uc(uc_dir)


if __name__ == "__main__":
    main()
