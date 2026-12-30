export type TipoTelefoneBR = "telefone" | "whatsapp";
export type TipoDocumentoBR = "cpf" | "cnpj";

export function mascaraTelefoneBR(
  valor: string,
  tipo: TipoTelefoneBR = "telefone"
): string {
  const n = valor.replace(/\D/g, "").slice(0, 11);

  if (!n) return "";
  if (n.length <= 2) return "(" + n;

  const ddd = n.slice(0, 2);
  const numero = n.slice(2);

  const limite =
    tipo === "whatsapp" ||
    numero.startsWith("9") ||
    numero.length > 8 ? 5 : 4;

  const inicio = numero.slice(0, limite);
  const fim = numero.slice(limite);

  return "(" + ddd + ") " + inicio +
    (fim ? "-" + fim : "");
}

export function normalizarTelefoneBR(
  valor: string,
  tipo: TipoTelefoneBR = "telefone"
): string {
  const texto = valor.trim();

  if (!texto) return "";

  if (!/^[0-9(). \-]+$/.test(texto)) {
    throw new Error("TELEFONE_INVALIDO");
  }

  const n = texto.replace(/\D/g, "");

  const valido = tipo === "whatsapp"
    ? /^[1-9][0-9]9[0-9]{8}$/.test(n)
    : /^[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(n);

  if (!valido) {
    throw new Error("TELEFONE_INVALIDO");
  }

  return mascaraTelefoneBR(n, tipo);
}

export function mascaraDataBR(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 8)
    .replace(/^(\d{2})(\d)/, "$1/$2")
    .replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
}

export function dataBRValida(valor: string): boolean {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(valor)) {
    return false;
  }

  const [dia, mes, ano] = valor.split("/").map(Number);

  if (ano < 1 || mes < 1 || mes > 12 || dia < 1) {
    return false;
  }

  const bissexto =
    ano % 4 === 0 &&
    (ano % 100 !== 0 || ano % 400 === 0);

  const dias = [
    31, bissexto ? 29 : 28, 31, 30,
    31, 30, 31, 31, 30, 31, 30, 31
  ];

  return dia <= dias[mes - 1];
}

export function mascaraHorarioBR(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 4)
    .replace(/^(\d{2})(\d)/, "$1:$2");
}

export function horarioBRValido(valor: string): boolean {
  return /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(valor);
}

export function mascaraCpfBR(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 11)
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
}

export function cpfBRValido(valor: string): boolean {
  const texto = valor.trim();

  if (!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(texto)) {
    return false;
  }

  const n = texto.replace(/\D/g, "");

  if (/^(\d)\1{10}$/.test(n)) return false;

  for (let tamanho = 9; tamanho <= 10; tamanho++) {
    let soma = 0;

    for (let i = 0; i < tamanho; i++) {
      soma += Number(n[i]) * (tamanho + 1 - i);
    }

    const resto = (soma * 10) % 11;
    const digito = resto === 10 ? 0 : resto;

    if (digito !== Number(n[tamanho])) return false;
  }

  return true;
}

export function mascaraCnpjBR(valor: string): string {
  const bruto = valor.toUpperCase().replace(/[^A-Z0-9]/g, "");

  const n = bruto.slice(0, 12) +
    bruto.slice(12).replace(/\D/g, "").slice(0, 2);

  return n
    .replace(/^(.{2})(.)/, "$1.$2")
    .replace(/^(.{6})(.)/, "$1.$2")
    .replace(/^(.{10})(.)/, "$1/$2")
    .replace(/^(.{15})(.)/, "$1-$2");
}

export function cnpjBRValido(valor: string): boolean {
  const texto = valor.trim().toUpperCase();

  if (!/^(?:[A-Z0-9]{12}\d{2}|[A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}-\d{2})$/.test(texto)) {
    return false;
  }

  const n = texto.replace(/[.\/-]/g, "");

  if (/^(\d)\1{13}$/.test(n)) return false;

  const pesos1 = [5,4,3,2,9,8,7,6,5,4,3,2];
  const pesos2 = [6,5,4,3,2,9,8,7,6,5,4,3,2];

  function calcular(base: string, pesos: number[]): number {
    let soma = 0;

    for (let i = 0; i < pesos.length; i++) {
      soma += (base.charCodeAt(i) - 48) * pesos[i];
    }

    const resto = soma % 11;

    return resto < 2 ? 0 : 11 - resto;
  }

  const d1 = calcular(n.slice(0, 12), pesos1);
  const d2 = calcular(n.slice(0, 12) + d1, pesos2);

  return n.slice(12) === String(d1) + String(d2);
}

export function normalizarDocumentoOpcionalBR(
  tipo: TipoDocumentoBR | null,
  valor: string
): string {
  const texto = valor.trim();

  if (!texto) return "";

  if (tipo === "cpf" && cpfBRValido(texto)) {
    return mascaraCpfBR(texto);
  }

  if (tipo === "cnpj" && cnpjBRValido(texto)) {
    return mascaraCnpjBR(texto);
  }

  throw new Error("DOCUMENTO_INVALIDO");
}