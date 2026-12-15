// Relatório do Resumo em PDF (baixa direto, sem janela de impressão).
// Mesmo estilo do relatório do Credenciamento: faixa colorida com logo, caixas de resumo,
// tabelas com cabeçalho na cor do app e linhas alternadas, rodapé com "Página X de Y".
// As bibliotecas (jsPDF e autoTable) só são carregadas quando alguém gera o relatório.

export interface LinhaRelatorio {
  rotulo: string;
  valor: string | number;
  /** Linha de destaque (ex.: horário da van), com os itens dela logo abaixo. */
  grupo?: boolean;
  total?: boolean;
}

/** Uma linha de tabela com qualquer número de colunas. */
export interface LinhaTabela {
  celulas: (string | number)[];
  grupo?: boolean;
  total?: boolean;
  /** Linha pintada de amarelo (ex.: 18 anos ou menos). */
  destaque?: boolean;
}

export interface BlocoRelatorio {
  secao: string;
  titulo: string;
  colunas: string[];
  linhas: LinhaTabela[];
  /** Tabela de contagem: a última coluna (números) fica estreita e alinhada à direita. */
  numerica?: boolean;
}

/** Converte linhas de contagem (rótulo e número) em linhas de tabela. */
export const linhasDeContagem = (l: LinhaRelatorio[]): LinhaTabela[] =>
  l.map((x) => ({ celulas: [x.rotulo, x.valor], grupo: x.grupo, total: x.total }));

export interface NumeroRelatorio {
  rotulo: string;
  valor: number;
  tom: 'texto' | 'aviso' | 'sucesso' | 'neutro';
}

export interface DadosRelatorio {
  /** Título grande da faixa, ex.: "Relatório do evento". */
  titulo: string;
  app: string;
  evento: string;
  detalhes: string; // data e local do evento
  contagem: string;
  autor: string;
  corPrimaria: string;
  corDestaque: string;
  logo: string; // data URL ou vazio
  numeros: NumeroRelatorio[];
  blocos: BlocoRelatorio[];
  /** Folha deitada, para tabelas com muitas colunas. */
  paisagem?: boolean;
  arquivo: string;
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const h = /^#?[0-9a-f]{6}$/i.test(hex) ? hex.replace('#', '') : '334155';
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
};

// As fontes padrão do PDF não têm alguns símbolos: troca por equivalentes.
const texto = (t: string | number) => String(t).replace(/[•●]/g, '·').replace(/[–—]/g, '-').replace(/[“”]/g, '"');

/** Converte o logo em PNG pequeno (até 160 px de altura); sem logo ou com erro, segue sem ele. */
function logoPng(src: string): Promise<{ data: string; proporcao: number } | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, 160 / img.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve({ data: c.toDataURL('image/png'), proporcao: img.naturalWidth / img.naturalHeight });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function gerarRelatorioPdf(d: DadosRelatorio): Promise<void> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const C = {
    primaria: rgb(d.corPrimaria),
    destaque: rgb(d.corDestaque),
    texto: rgb('#1E293B'),
    suave: rgb('#64748B'),
    borda: rgb('#D8E1EA'),
    listra: rgb('#F4F8FB'),
    grupo: rgb('#E9EFF5'),
    sucesso: rgb('#2E8B57'),
    aviso: rgb('#B7791F'),
  };
  const corDoTom = { texto: C.texto, aviso: C.aviso, sucesso: C.sucesso, neutro: C.suave };

  const doc = new jsPDF({ orientation: d.paisagem ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 12;
  const logo = await logoPng(d.logo);
  const agora = new Date();
  const gerado = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
  // Nome do app e do evento; se forem iguais, aparece uma vez só.
  const tituloCurto = texto(d.app.trim().toLowerCase() === d.evento.trim().toLowerCase() ? d.evento : `${d.app} · ${d.evento}`);

  // Cabeçalho completo só na 1ª página; nas demais, uma faixa compacta.
  const cabecalho = (primeira: boolean) => {
    const faixa = primeira ? 30 : 14;
    doc.setFillColor(...C.primaria);
    doc.rect(0, 0, W, faixa, 'F');
    doc.setFillColor(...C.destaque);
    doc.rect(0, faixa, W, 1.2, 'F');
    let x = M;
    if (logo) {
      const h = primeira ? 14 : 8;
      const w = Math.min(h * logo.proporcao, 45);
      doc.addImage(logo.data, 'PNG', x, (faixa - h) / 2, w, h, 'logo', 'FAST');
      x += w + 6;
    }
    doc.setTextColor(255, 255, 255);
    if (primeira) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text(texto(d.titulo), x, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(tituloCurto, x, 19.5);
      if (d.detalhes) {
        doc.setFontSize(8.5);
        doc.text(texto(d.detalhes), x, 24.5);
      }
      doc.setFontSize(8);
      doc.text(`Gerado em ${gerado}`, W - M, 13, { align: 'right' });
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`${texto(d.titulo)} · ${tituloCurto}`, x, 8.8);
    }
    return faixa + 1.2;
  };
  const topoPagina = 22; // abaixo da faixa compacta
  const novaPagina = () => {
    doc.addPage();
    cabecalho(false);
    return topoPagina;
  };

  let y = cabecalho(true) + 7;

  // Caixas de resumo (só se o card "Números do evento" foi escolhido).
  if (d.numeros.length) {
    const gap = 4;
    const bw = (W - 2 * M - gap * (d.numeros.length - 1)) / d.numeros.length;
    const bh = 15;
    d.numeros.forEach((n, i) => {
      const bx = M + i * (bw + gap);
      const cor = corDoTom[n.tom];
      doc.setDrawColor(...C.borda);
      doc.setFillColor(...C.listra);
      doc.roundedRect(bx, y, bw, bh, 2, 2, 'FD');
      doc.setFillColor(...cor);
      doc.rect(bx, y + 2, 1.2, bh - 4, 'F');
      doc.setTextColor(...C.suave);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(texto(n.rotulo).toUpperCase(), bx + 5, y + 5.5);
      doc.setTextColor(...cor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(String(n.valor), bx + 5, y + 12);
    });
    y += bh + 5;
  }

  doc.setTextColor(...C.suave);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(texto(`Contagem: ${d.contagem}  ·  Gerado por ${d.autor}`), M, y);
  y += 7;

  let secaoAtual = '';
  for (const b of d.blocos) {
    // Título da seção (com espaço para pelo menos o começo da tabela).
    if (b.secao !== secaoAtual) {
      if (y > H - 50) y = novaPagina();
      secaoAtual = b.secao;
      doc.setTextColor(...C.primaria);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(texto(b.secao).toUpperCase(), M, y);
      doc.setDrawColor(...C.destaque);
      doc.setLineWidth(0.6);
      doc.line(M, y + 1.8, W - M, y + 1.8);
      y += 8;
    }
    if (y > H - 40) y = novaPagina();
    doc.setTextColor(...C.texto);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(texto(b.titulo), M, y);
    y += 2.5;

    const temGrupos = b.linhas.some((l) => l.grupo);
    const ultima = b.colunas.length - 1;
    autoTable(doc, {
      startY: y,
      head: [b.colunas.map(texto)],
      body: b.linhas.map((l) => l.celulas.map(texto)),
      margin: { left: M, right: M, top: topoPagina, bottom: 16 },
      theme: 'grid',
      styles: {
        font: 'helvetica', fontSize: 8.5, textColor: C.texto, lineColor: C.borda, lineWidth: 0.2, valign: 'middle', overflow: 'linebreak',
        cellPadding: { top: 2, bottom: 2, left: 3, right: 3 },
      },
      headStyles: { fillColor: C.primaria, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: C.listra },
      columnStyles: b.numerica ? { [ultima]: { cellWidth: 38, halign: 'right' } } : {},
      didParseCell: (c) => {
        if (c.section === 'head' && b.numerica && c.column.index === ultima) c.cell.styles.halign = 'right';
        if (c.section !== 'body') return;
        const l = b.linhas[c.row.index];
        if (l.grupo) {
          c.cell.styles.fillColor = C.grupo;
          c.cell.styles.fontStyle = 'bold';
        } else if (l.destaque) {
          c.cell.styles.fillColor = [254, 240, 138]; // amarelo
        } else if (l.total) {
          c.cell.styles.fontStyle = 'bold';
          c.cell.styles.fillColor = [255, 255, 255];
        } else if (temGrupos && c.column.index === 0) {
          c.cell.styles.cellPadding = { top: 2, bottom: 2, left: 8, right: 3 };
        }
        if (l.celulas.slice(1).every((x) => x === '') && c.column.index === 0) c.cell.styles.textColor = C.suave;
      },
      didDrawPage: (p) => {
        if (p.pageNumber > 1) cabecalho(false);
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
  }

  // Rodapé com numeração em todas as páginas.
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...C.borda);
    doc.setLineWidth(0.3);
    doc.line(M, H - 10, W - M, H - 10);
    doc.setTextColor(...C.suave);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`${tituloCurto} · Documento de uso interno`, M, H - 5.5);
    doc.text(`Página ${i} de ${paginas}`, W - M, H - 5.5, { align: 'right' });
  }

  doc.save(d.arquivo);
}
