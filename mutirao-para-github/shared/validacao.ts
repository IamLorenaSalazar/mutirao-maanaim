// Validações e formatações usadas tanto no site quanto no servidor.

export const somenteDigitos = (v: string) => (v ?? '').replace(/\D/g, '');

export function validarCPF(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = digito(cpf.slice(0, 9), 10);
  const d2 = digito(cpf.slice(0, 10), 11);
  return d1 === Number(cpf[9]) && d2 === Number(cpf[10]);
}

export function formatarCPF(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatarTelefone(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatarData(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Converte DD/MM/AAAA em Date, ou null se a data não existir (ex.: 31/02). */
export function lerDataBR(valor: string): Date | null {
  const d = somenteDigitos(valor);
  if (d.length !== 8) return null;
  const dia = Number(d.slice(0, 2));
  const mes = Number(d.slice(2, 4));
  const ano = Number(d.slice(4, 8));
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return null;
  return data;
}

/** Converte AAAA-MM-DD (formato do campo de data do painel) em Date UTC. */
export function lerDataISO(valor: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? '');
  if (!m) return null;
  return lerDataBR(`${m[3]}${m[2]}${m[1]}`);
}

export function dataISOparaBR(valor: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : valor ?? '';
}

export function idadeEm(nascimento: Date, referencia: Date): number {
  let idade = referencia.getUTCFullYear() - nascimento.getUTCFullYear();
  const mesDif = referencia.getUTCMonth() - nascimento.getUTCMonth();
  if (mesDif < 0 || (mesDif === 0 && referencia.getUTCDate() < nascimento.getUTCDate())) idade--;
  return idade;
}

/** `exigirMaioridade`: falso na inscrição avulsa feita pelo Administrador (sem bloqueio de idade). */
export function erroNascimento(valor: string, dataEvento: string, exigirMaioridade = true): string {
  const d = somenteDigitos(valor);
  if (!d) return 'Informe sua data de nascimento';
  if (d.length < 8) return 'Data incompleta. Use dia/mês/ano, ex.: 25/03/1990';
  const nasc = lerDataBR(valor);
  if (!nasc) return 'Essa data não existe. Confira o dia e o mês';
  const hoje = new Date();
  if (nasc > hoje) return 'A data não pode ser no futuro';
  if (nasc.getUTCFullYear() < 1900) return 'Confira o ano de nascimento';
  const evento = lerDataISO(dataEvento) ?? hoje;
  if (exigirMaioridade && idadeEm(nasc, evento) < 18) return 'É preciso ter 18 anos ou mais no dia do mutirão';
  return '';
}

export function erroCPF(valor: string): string {
  const d = somenteDigitos(valor);
  if (!d) return 'Informe seu CPF';
  if (d.length < 11) return 'O CPF tem 11 números';
  if (!validarCPF(d)) return 'CPF inválido. Confira os números';
  return '';
}

export function erroCelular(valor: string, obrigatorio = true): string {
  const d = somenteDigitos(valor);
  if (!d) return obrigatorio ? 'Informe o número com DDD' : '';
  if (d.startsWith('55') && d.length > 11) return 'Não coloque o 55. Comece pelo DDD, ex.: 27';
  if (d.length < 11) return 'Número incompleto. Use DDD + 9 dígitos, ex.: (27) 99999-9999';
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return 'DDD inválido';
  if (d[2] !== '9') return 'Celular deve começar com 9 depois do DDD';
  return '';
}

export function erroNome(valor: string): string {
  const partes = (valor ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'Informe o nome completo';
  if (partes.length < 2) return 'Escreva nome e sobrenome';
  return '';
}

export function erroSenha(valor: string): string {
  if ((valor ?? '').length < 8) return 'A senha precisa ter pelo menos 8 caracteres';
  if (!/[A-Za-z]/.test(valor) || !/\d/.test(valor)) return 'Use letras e números na senha';
  return '';
}

export const normalizarTexto = (v: string) => (v ?? '').replace(/\s+/g, ' ').trim();
