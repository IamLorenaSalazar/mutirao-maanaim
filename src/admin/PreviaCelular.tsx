import { useState } from 'react';
import { ArrowLeft, ArrowRight, Bus, Cake, CalendarDays, Car, Church, ClipboardList, Info, MapPin, ShieldCheck, Sunrise } from 'lucide-react';
import type { Aparencia, Evento } from '../../shared/tipos';
import { dataISOparaBR } from '../../shared/validacao';
import { cx } from '../components/ui';
import { Logo } from '../components/Moldura';
import { classeFundoCapa, ElementoDecorativo } from '../components/ElementoDecorativo';
import { IconeRequisitoSvg } from '../components/IconeRequisito';
import { lerPassos, lerRequisitos, textoSelo } from '../../shared/inicio';

type Tela = 'inicio' | 'identificacao' | 'formulario';

/**
 * Réplica das telas do voluntário (mesmo visual de TelaApp/Voluntario), com os dados reais
 * do evento e a aparência que está sendo editada. Não é clicável: só para conferir.
 */
export function PreviaCelular({ aparencia: a, eventos, totalPassos = 7 }: { aparencia: Aparencia; eventos: Evento[]; totalPassos?: number }) {
  const [tela, setTela] = useState<Tela>('inicio');
  const evento = eventos.find((e) => e.situacao === 'Aberto') ?? eventos[0] ?? null;
  const chip = 'inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[0.7rem] font-semibold';
  const requisitos = lerRequisitos(a.inicio_requisitos ?? '');
  const passos = lerPassos(a.inicio_passos ?? '');

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Tela da prévia">
        {([['inicio', 'Início'], ['identificacao', 'CPF'], ['formulario', 'Passos']] as [Tela, string][]).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tela === id}
            onClick={() => setTela(id)}
            className={cx('min-h-9 min-w-0 truncate rounded-lg px-1 text-[0.74rem] font-semibold transition xl:text-[0.8rem]', tela === id ? 'bg-white text-primaria shadow-sm' : 'text-slate-500 hover:text-slate-700')}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {/* Moldura do celular */}
      <div className="mx-auto w-full max-w-[320px] rounded-[2.6rem] bg-slate-900 p-2.5 shadow-2xl shadow-slate-900/30">
        <div className="relative h-[min(600px,calc(100dvh-13rem))] min-h-[440px] overflow-hidden rounded-[2.1rem] bg-white" style={{ fontSize: '14px' }} aria-hidden>
          <div className="absolute top-2 left-1/2 z-20 h-5 w-24 -translate-x-1/2 rounded-full bg-slate-900" />
          <div className="flex h-full flex-col overflow-y-auto">
            {tela === 'inicio' && (
              <>
                <div className={`relative overflow-hidden rounded-b-[1.6rem] px-4 pt-10 pb-5 text-white ${classeFundoCapa(a.fundo_capa)}`}>
                  <div className="pointer-events-none absolute -top-12 -right-12 size-40 rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute -bottom-16 -left-8 size-36 rounded-full bg-secundaria/40 blur-2xl" />
                  <div className="relative flex items-center gap-2.5">
                    <Logo aparencia={a} tamanho={38} claro />
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold">{a.nome_app}</p>
                      {a.subtitulo && <p className="truncate text-[0.72rem] font-medium text-white/80">{a.subtitulo}</p>}
                    </div>
                  </div>
                  <div className="relative mt-5 space-y-2">
                    {evento ? (
                      <>
                        {textoSelo(a.inicio_selo, evento.regiao) && (
                          <p className="font-destaque text-[0.6rem] font-bold tracking-widest text-white/75 uppercase">{textoSelo(a.inicio_selo, evento.regiao)}</p>
                        )}
                        <p className="font-titulo text-[1.35rem] leading-tight font-bold">{evento.nome}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <span className={chip}><CalendarDays className="size-3" />{dataISOparaBR(evento.data)}</span>
                          {evento.local && <span className={chip}><MapPin className="size-3" />{evento.local}</span>}
                        </div>
                      </>
                    ) : (
                      <p className="font-titulo text-[1.35rem] leading-tight font-bold">Inscrições</p>
                    )}
                  </div>
                  <ElementoDecorativo tipo={a.elemento_capa} className="relative mt-4 !h-[10px]" />
                </div>

                <div className="flex-1 space-y-4 px-4 pt-4 pb-4">
                  {!evento ? (
                    (a.inicio_sem_evento_titulo || a.inicio_sem_evento_texto) && <CaixaAviso titulo={a.inicio_sem_evento_titulo}>{a.inicio_sem_evento_texto}</CaixaAviso>
                  ) : evento.situacao === 'Fechado' ? (
                    (a.inicio_fechado_titulo || a.inicio_fechado_texto) && <CaixaAviso titulo={a.inicio_fechado_titulo} tipo="alerta">{a.inicio_fechado_texto}</CaixaAviso>
                  ) : (
                    evento.aviso_inscricao && <CaixaAviso>{evento.aviso_inscricao}</CaixaAviso>
                  )}
                  {evento && (
                    <>
                      {requisitos.length > 0 && (
                        <div className="space-y-2">
                          {a.inicio_requisitos_titulo && <p className="text-[0.62rem] font-bold tracking-wider text-slate-500 uppercase">{a.inicio_requisitos_titulo}</p>}
                          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                            {requisitos.map((r, n) => (
                              <div key={n} className="flex items-center gap-2.5 px-3 py-2.5">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primaria/10 text-primaria"><IconeRequisitoSvg icone={r.icone} className="size-3.5" /></span>
                                <span className="text-[0.78rem] font-medium text-slate-800">{r.texto}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {passos.length > 0 && (
                        <div className="space-y-2">
                          {a.inicio_passos_titulo && <p className="text-[0.62rem] font-bold tracking-wider text-slate-500 uppercase">{a.inicio_passos_titulo}</p>}
                          {passos.map((t, n) => (
                            <div key={n} className="flex items-center gap-2.5">
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secundaria text-[0.7rem] font-bold text-white">{n + 1}</span>
                              <span className="text-[0.78rem] text-slate-700">{t}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  {a.texto_rodape && <p className="pt-1 text-center text-[0.65rem] text-slate-400">{a.texto_rodape}</p>}
                </div>
                {evento && (
                  <BarraAcao>
                    <ClipboardList className="size-4" /> {evento.situacao === 'Fechado' ? a.inicio_botao_fechado : a.inicio_botao}
                  </BarraAcao>
                )}
              </>
            )}

            {tela === 'identificacao' && (
              <>
                <BarraTopo aparencia={a} titulo="Identificação" />
                <div className="flex-1 space-y-4 px-4 pt-5">
                  <div>
                    <p className="font-titulo text-lg font-bold text-slate-900">Qual é o seu CPF?</p>
                    <p className="text-[0.78rem] text-slate-600">Só os números. Os pontos aparecem sozinhos.</p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[0.8rem] font-semibold text-slate-800">CPF</p>
                    <div className="flex min-h-11 items-center justify-center rounded-xl border-2 border-primaria bg-white text-lg tracking-wider text-slate-400 ring-4 ring-primaria/15">000.000.000-00</div>
                  </div>
                </div>
                <BarraAcao>Continuar <ArrowRight className="size-4" /></BarraAcao>
              </>
            )}

            {tela === 'formulario' && (
              <>
                <BarraTopo aparencia={a} titulo="Ida" passo={`4 de ${totalPassos}`} progresso={4 / totalPassos} />
                <div className="flex-1 space-y-3 px-4 pt-5">
                  <p className="text-[0.8rem] font-semibold text-slate-800">Como você vai chegar ao Maanaim?</p>
                  {[
                    [Car, 'Vou de carro próprio na sexta-feira', '', false],
                    [Sunrise, 'Vou de carro próprio no sábado', 'Precisa chegar antes das 07:00h', false],
                    ...(evento?.horarios_van.length ? [[Bus, 'Preciso da van', 'A van sai somente na sexta-feira', true]] : []),
                  ].map(([I, t, d, marcado]) => {
                    const Icone = I as typeof Car;
                    return (
                      <div key={t as string} className={cx('flex items-center gap-2.5 rounded-xl border-2 px-3 py-2.5', marcado ? 'border-primaria bg-primaria/[0.08] text-primaria' : 'border-slate-200 bg-white')}>
                        <Icone className="size-5 shrink-0 text-primaria" />
                        <span className="flex-1">
                          <span className="block text-[0.8rem] leading-snug font-semibold">{t as string}</span>
                          {d && <span className="block text-[0.68rem] text-slate-500">{d as string}</span>}
                        </span>
                        <span className={cx('flex size-5 items-center justify-center rounded-full border-2', marcado ? 'border-primaria bg-primaria' : 'border-slate-300')} />
                      </div>
                    );
                  })}
                  {evento?.horarios_van.length ? (
                    <CaixaAviso titulo="Horários da van">{evento.horarios_van.map((h) => `Sexta-feira às ${h.hora}`).join(' • ')}</CaixaAviso>
                  ) : null}
                </div>
                <BarraAcao>Próximo <ArrowRight className="size-4" /></BarraAcao>
              </>
            )}
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-slate-500">
        {evento ? `Mostrando o evento “${evento.nome}”.` : 'Crie um evento para ver a prévia com os dados dele.'} A prévia muda na hora; salve para valer no app.
      </p>
    </div>
  );
}

function BarraTopo({ aparencia, titulo, passo, progresso }: { aparencia: Aparencia; titulo: string; passo?: string; progresso?: number }) {
  void aparencia;
  return (
    <div className="sticky top-0 z-10 bg-gradient-to-r from-primaria to-escura pt-8 text-white shadow-md">
      <div className="flex h-11 items-center gap-1 px-2">
        <span className="flex size-8 items-center justify-center"><ArrowLeft className="size-5" /></span>
        <p className="flex-1 truncate text-[0.95rem] font-semibold">{titulo}</p>
        {passo && <span className="pr-2 text-[0.7rem] font-semibold text-white/80">{passo}</span>}
      </div>
      {progresso !== undefined && (
        <div className="h-1 bg-white/20">
          <div className="h-full rounded-r-full bg-white" style={{ width: `${Math.round(progresso * 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function BarraAcao({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 border-t border-slate-200/80 bg-white/95 px-3 pt-2.5 pb-4">
      <div className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primaria text-[0.85rem] font-semibold text-white shadow-md shadow-primaria/20">{children}</div>
    </div>
  );
}

function CaixaAviso({ titulo, tipo = 'info', children }: { titulo?: string; tipo?: 'info' | 'alerta'; children: React.ReactNode }) {
  return (
    <div className={cx('flex gap-2 rounded-xl border p-3 text-[0.75rem] leading-relaxed', tipo === 'alerta' ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-blue-200 bg-blue-50 text-blue-950')}>
      <Info className={cx('mt-0.5 size-3.5 shrink-0', tipo === 'alerta' ? 'text-amber-700' : 'text-blue-700')} />
      <div className="min-w-0 space-y-0.5">
        {titulo && <p className="font-semibold">{titulo}</p>}
        <p className="whitespace-pre-line">{children}</p>
      </div>
    </div>
  );
}
