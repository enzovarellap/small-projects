#!/usr/bin/env bash
# As últimas versões do site que passaram no teste no ar, anexadas a uma release (artifact do Actions tem prazo; anexo, não).
# Uso: guardadas.sh guardar <pasta> | guardadas.sh baixar <pasta>
# Precisa de GH_TOKEN e GH_REPO; guardar, também de GITHUB_SHA. PAUSA: segundos da primeira espera entre tentativas.
set -euo pipefail
export LC_ALL=C
RELEASE=site-no-ar
FICAM=3
PAUSA="${PAUSA:-10}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

erro() {
  echo "::error::$1"
  exit 1
}
tentar() {
  local n
  for n in 1 2 3 4 5; do
    "$@" && return 0
    echo "Tentativa $n de 5 falhou: $1" >&2
    [ "$n" = 5 ] || sleep "$((PAUSA * n))"
  done
  return 1
}
# Pela lista de releases, e não por "release view": assim release que não existe dá lista vazia, e só falha da API dá erro.
consultar() { gh api --paginate "repos/$GH_REPO/releases?per_page=100" --jq "$1" > "$2"; }
versoes() { consultar ".[] | select(.tag_name == \"$RELEASE\") | .assets[] | select(.state == \"uploaded\") | .name" "$tmp/nomes"; }
# O nome começa pela hora em que foi guardada: a ordem do texto é a do tempo, também se alguém rodar de novo uma rodada antiga.
mais_novas() { sed -n '/^site-.*\.tgz$/p' "$tmp/nomes" | sort -r; }

criar_release() {
  consultar '.[].tag_name' "$tmp/releases" || return 1
  grep -qx "$RELEASE" "$tmp/releases" ||
    gh release create "$RELEASE" --target "$GITHUB_SHA" --prerelease --title "Site no ar" --notes "Últimas versões que passaram no teste no ar. O pages.yml volta para a mais nova se uma publicação falhar."
}
baixar_anexo() {
  gh release download "$RELEASE" --pattern "$1" --dir "$tmp" --clobber && tar -tzf "$tmp/$1" > /dev/null
}

case "${1:-}" in
  guardar)
    arquivo="site-$(date -u +%Y%m%dT%H%M%SZ)-${GITHUB_SHA::7}.tgz"
    tar -czf "$tmp/$arquivo" -C "$2" .
    tentar criar_release || erro "Não deu para abrir a release $RELEASE."
    tentar gh release upload "$RELEASE" "$tmp/$arquivo" --clobber || erro "Não deu para guardar $arquivo."
    echo "Guardada: $arquivo"
    # Só agora saem as antigas. Sobrar uma não atrapalha: a próxima rodada tenta de novo.
    tentar versoes || { echo "::warning::Não deu para listar as versões antigas."; exit 0; }
    mais_novas | tail -n "+$((FICAM + 1))" > "$tmp/velhas"
    while read -r velha; do
      gh release delete-asset "$RELEASE" "$velha" --yes < /dev/null || echo "::warning::Não deu para apagar $velha."
    done < "$tmp/velhas"
    ;;
  baixar)
    tentar versoes || erro "A API do GitHub falhou 5 vezes: não dá para saber que versões estão guardadas."
    mais_novas > "$tmp/boas"
    [ -s "$tmp/boas" ] || erro "Não há versão boa guardada."
    read -r boa < "$tmp/boas"
    tentar baixar_anexo "$boa" || erro "Não deu para baixar $boa."
    mkdir -p "$2"
    tar -xzf "$tmp/$boa" -C "$2"
    echo "Baixada: $boa"
    ;;
  *)
    erro "Uso: guardadas.sh guardar|baixar <pasta>"
    ;;
esac
