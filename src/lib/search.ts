/** Texto para a pesquisa dos seletores: sem acento e sem maiúsculas ("sao" acha "SÃO PAULO"). */
export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function matchesSearch(text: string, term: string) {
  return normalizeSearch(text).includes(normalizeSearch(term.trim()));
}
