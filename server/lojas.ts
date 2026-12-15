// Abre uma loja do Netlify Blobs (configuração da planilha, limites de tentativas, visitas).
//
// Com dois sites no Netlify (inscrição e interno), cada site teria as suas próprias lojas.
// Para os dois usarem as MESMAS, o site de inscrição aponta para as lojas do site interno com:
//   BLOBS_SITE_ID = ID do site interno (Site configuration > General > Site details > Site ID)
//   BLOBS_TOKEN   = token de acesso pessoal do Netlify (User settings > Applications > Personal access tokens)
// Sem essas variáveis, usa as lojas do próprio site (ou lança erro fora do Netlify, e aí o app usa arquivos locais).

import { getStore } from '@netlify/blobs';

export function abrirLoja(nome: string) {
  const siteID = process.env.BLOBS_SITE_ID?.trim();
  const token = process.env.BLOBS_TOKEN?.trim();
  if (siteID && token) return getStore({ name: nome, consistency: 'strong', siteID, token });
  return getStore({ name: nome, consistency: 'strong' });
}
