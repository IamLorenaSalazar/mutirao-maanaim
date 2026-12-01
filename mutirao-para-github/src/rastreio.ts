// Avisa o painel sobre visitas (anônimas): em qual tela a pessoa está, se enviou, se esperou na fila.
// Nunca envia CPF, nome ou outro dado pessoal. Falhas aqui nunca atrapalham a inscrição.

import type { EventoVisita, TipoVisita } from '../shared/visitas';

function codigoDaAba(): string {
  try {
    let c = sessionStorage.getItem('mm_visita');
    if (!c) {
      c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
      sessionStorage.setItem('mm_visita', c);
    }
    return c;
  } catch {
    return Math.random().toString(36).slice(2, 14).padEnd(10, '0');
  }
}

function dispositivo(): EventoVisita['dispositivo'] {
  const w = Math.min(window.screen?.width ?? 1024, window.innerWidth || 1024);
  return w < 640 ? 'celular' : w < 1024 ? 'tablet' : 'computador';
}

function origem(): string {
  const ref = (document.referrer || '').toLowerCase();
  const params = new URLSearchParams(location.search);
  const utm = (params.get('utm_source') || params.get('origem') || '').toLowerCase();
  const fonte = utm || ref;
  if (!fonte || ref.includes(location.host)) return utm ? 'outro' : 'direto';
  if (/whatsapp|wa\.me/.test(fonte)) return 'whatsapp';
  if (/instagram/.test(fonte)) return 'instagram';
  if (/facebook|fb\./.test(fonte)) return 'facebook';
  if (/google/.test(fonte)) return 'google';
  return 'outro';
}

const s = codigoDaAba();
let telaAtual = 'inicio';
let fila: EventoVisita[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function enviarFila() {
  timer = null;
  if (!fila.length) return;
  const corpo = JSON.stringify({ eventos: fila.splice(0, 20) });
  try {
    const blob = new Blob([corpo], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/visita', blob)) {
      fetch('/api/visita', { method: 'POST', body: corpo, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => undefined);
    }
  } catch {
    /* sem problema: é só estatística */
  }
  if (fila.length) timer = setTimeout(enviarFila, 300);
}

function registrar(tipo: TipoVisita, extra: Partial<EventoVisita> = {}) {
  fila.push({ s, tipo, tela: telaAtual, dispositivo: dispositivo(), origem: origem(), ...extra });
  if (!timer) timer = setTimeout(enviarFila, 400); // junta eventos próximos num envio só
}

let iniciado = false;
/** Conta a visita e manda um sinal a cada 20 s enquanto a página estiver aberta e visível. */
export function iniciarRastreio() {
  if (iniciado) return;
  iniciado = true;
  registrar('visita');
  setInterval(() => {
    if (document.visibilityState === 'visible') registrar('ativo');
  }, 20_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registrar('ativo');
    else enviarFila();
  });
}

export function marcarTela(tela: string) {
  if (tela === telaAtual) return;
  telaAtual = tela;
  registrar('tela');
}

export const registrarEnvio = (ok: boolean) => registrar(ok ? 'envio_ok' : 'envio_erro');
export const registrarEspera = () => registrar('espera');
