import { useEffect, useState } from 'react';
import { ImageUp, RotateCcw, Save, Trash2 } from 'lucide-react';
import { APARENCIA_PADRAO, type Aparencia } from '../../shared/tipos';
import { chamar, ErroApi, mensagemDe } from '../api';
import { aplicarTema } from '../tema';
import { AreaTexto, Aviso, Botao, Campo, Cartao, Entrada } from '../components/ui';
import { Logo } from '../components/Moldura';
import type { ContextoPainel } from './Painel';
import { PreviaCelular } from './PreviaCelular';
import { EditorTelaInicial } from './EditorTelaInicial';

/** Reduz a imagem para caber numa célula da planilha (limite ~45 mil caracteres). */
async function prepararLogo(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error('imagem'));
      i.src = url;
    });
    for (const lado of [256, 192, 128, 96]) {
      const escala = Math.min(1, lado / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const [tipo, q] of [['image/webp', 0.85], ['image/png', 1], ['image/jpeg', 0.85]] as const) {
        const dados = canvas.toDataURL(tipo, q);
        if (dados.startsWith(`data:${tipo}`) && dados.length <= 45000) return dados;
      }
    }
    throw new Error('grande');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AparenciaTela({ ctx }: { ctx: ContextoPainel }) {
  const original = ctx.publico?.aparencia ?? APARENCIA_PADRAO;
  const [a, setA] = useState<Aparencia>(original);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Pré-visualização ao vivo; ao sair sem salvar, volta ao tema salvo.
  useEffect(() => aplicarTema(a, ' • Organização'), [a]);
  useEffect(() => () => aplicarTema(ctx.publico?.aparencia ?? APARENCIA_PADRAO, ' • Organização'), [ctx.publico]);

  const mudar = <K extends keyof Aparencia>(k: K, v: Aparencia[K]) => setA((x) => ({ ...x, [k]: v }));

  async function escolherLogo(arquivo?: File) {
    if (!arquivo) return;
    try {
      mudar('logo', await prepararLogo(arquivo));
      setErros((e) => ({ ...e, logo: '' }));
    } catch {
      setErros((e) => ({ ...e, logo: 'Não foi possível usar esta imagem. Tente um arquivo PNG ou JPG.' }));
    }
  }

  async function salvar() {
    setOcupado(true);
    setMsg(null);
    setErros({});
    try {
      await chamar('PUT', '/admin/aparencia', { aparencia: a });
      await ctx.aoMudarPublico();
      setMsg({ tipo: 'sucesso', texto: 'Aparência salva. Todos já veem a nova versão.' });
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  const Cor = ({ k, rotulo }: { k: 'cor_primaria' | 'cor_secundaria' | 'cor_fundo'; rotulo: string }) => (
    <Campo rotulo={rotulo} erro={erros[k]} id={k}>
      <div className="flex items-center gap-2">
        <input id={k} type="color" value={a[k]} onChange={(e) => mudar(k, e.target.value)} className="h-12 w-14 shrink-0 cursor-pointer rounded-xl border-2 border-slate-200 bg-white p-1" />
        <Entrada aria-label={`${rotulo} (código)`} className="!min-h-12 min-w-0 flex-1 !px-3 !py-2 font-mono !text-base" value={a[k]} onChange={(e) => mudar(k, e.target.value)} />
      </div>
    </Campo>
  );

  return (
    <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <Cartao className="space-y-5">
        <h2 className="text-xl font-bold">Identidade</h2>
        <div className="grid gap-5 xl:grid-cols-2">
          <Campo rotulo="Nome do app" id="an"><Entrada id="an" value={a.nome_app} onChange={(e) => mudar('nome_app', e.target.value)} /></Campo>
          <Campo rotulo="Subtítulo" id="as"><Entrada id="as" value={a.subtitulo} onChange={(e) => mudar('subtitulo', e.target.value)} /></Campo>
        </div>
        <Campo rotulo="Logo" erro={erros.logo} ajuda="A imagem é reduzida automaticamente. Prefira PNG com fundo transparente.">
          <div className="flex flex-wrap items-center gap-3">
            <Logo aparencia={a} tamanho={64} />
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-primaria/25 bg-white px-4 font-semibold text-primaria">
              <ImageUp className="size-5" aria-hidden /> Escolher imagem
              <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => escolherLogo(e.target.files?.[0])} />
            </label>
            {a.logo && <Botao variante="perigo" onClick={() => mudar('logo', '')}><Trash2 className="size-4" aria-hidden /> Remover</Botao>}
          </div>
        </Campo>

        <Aviso tipo="info">Cores, fontes e elementos decorativos (bancos, colunas, tijolos) ficam no menu <strong>Identidade visual</strong>.</Aviso>

        <h2 className="pt-2 text-xl font-bold">Textos e links</h2>
        <Campo rotulo="Link padrão do grupo de WhatsApp" erro={erros.link_grupo_padrao} id="alg" ajuda="Usado quando o evento não tiver um link próprio.">
          <Entrada id="alg" type="url" placeholder="https://chat.whatsapp.com/..." value={a.link_grupo_padrao} onChange={(e) => mudar('link_grupo_padrao', e.target.value)} />
        </Campo>
        <Campo rotulo="Texto do rodapé" id="ar"><Entrada id="ar" value={a.texto_rodape} onChange={(e) => mudar('texto_rodape', e.target.value)} /></Campo>
        <Campo rotulo="Texto de autorização dos dados (LGPD)" id="al"><AreaTexto id="al" value={a.texto_lgpd} onChange={(e) => mudar('texto_lgpd', e.target.value)} /></Campo>

        <h2 className="pt-2 text-xl font-bold">Tela inicial</h2>
        <EditorTelaInicial a={a} mudar={mudar} erros={erros} />

        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Botao grande onClick={salvar} carregando={ocupado}><Save className="size-5" aria-hidden /> Salvar aparência</Botao>
          <Botao grande variante="secundario" onClick={() => setA(original)}>Desfazer mudanças</Botao>
        </div>
      </Cartao>

      <div className="sm:sticky sm:top-24 sm:self-start">
        <p className="mb-2 font-semibold text-slate-600">Prévia no celular</p>
        <PreviaCelular
          aparencia={a}
          eventos={ctx.eventos}
          totalPassos={(ctx.publico?.campos ?? []).some((c) => c.ativo && c.local === 'extra') ? 8 : 7}
        />
      </div>
    </div>
  );
}
