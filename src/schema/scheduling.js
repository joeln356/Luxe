import { z } from "https://cdn.jsdelivr.net/npm/zod@3.25.76/+esm";

export const FUSO_HORARIO = "Africa/Luanda";

// Duração em minutos
export const SERVICOS = {
  corte: { nome: "Corte Clássico", duracao: 45 },
  barba: { nome: "Barba Completa", duracao: 30 },
  corteBarba: { nome: "Corte + Barba", duracao: 75 },
  tratamento: { nome: "Tratamento Capilar", duracao: 40 },
  coloracao: { nome: "Coloração", duracao: 60 },
  hidratacao: { nome: "Hidratação", duracao: 30 },
};

export const PROFISSIONAIS = ["alessandro", "rafael", "matheus"];

// Mesmos horários do <select> (início do atendimento)
export const HORARIOS_DISPONIVEIS = [
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

// 0 = domingo ... 6 = sábado
const FUNCIONAMENTO = {
  0: { abre: "10:00", fecha: "15:00" },
  1: { abre: "09:00", fecha: "20:00" },
  2: { abre: "09:00", fecha: "20:00" },
  3: { abre: "09:00", fecha: "20:00" },
  4: { abre: "09:00", fecha: "20:00" },
  5: { abre: "09:00", fecha: "20:00" },
  6: { abre: "08:00", fecha: "18:00" },
};

const paraMinutos = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const deMinutos = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// Data e hora actuais em Luanda (não depende do fuso do servidor/navegador)
export function agoraEmLuanda() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO_HORARIO,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return {
    data: `${p.year}-${p.month}-${p.day}`, // yyyy-mm-dd
    minutos: Number(p.hour) * 60 + Number(p.minute),
  };
}

// yyyy-mm-dd (rejeita 2026-02-31)
const dataExiste = (data) => {
  const d = new Date(`${data}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data;
};

const diaDaSemana = (data) => new Date(`${data}T00:00:00Z`).getUTCDay();

const temServico = (s) =>
  typeof s === "string" && Object.prototype.hasOwnProperty.call(SERVICOS, s);

const formatoDataValido = (d) =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && dataExiste(d);

// Regra central: usada no schema e para filtrar os horários na interface.
// Devolve { campo, mensagem } ou null
export function erroDeHorario(servico, data, hora) {
  if (
    !temServico(servico) ||
    !formatoDataValido(data) ||
    typeof hora !== "string" ||
    !HORARIOS_DISPONIVEIS.includes(hora)
  ) {
    return null;
  }

  const agora = agoraEmLuanda();

  if (data < agora.data) {
    return { campo: "date", mensagem: "A data não pode estar no passado." };
  }

  const { abre, fecha } = FUNCIONAMENTO[diaDaSemana(data)];
  const abertura = paraMinutos(abre);
  const fecho = paraMinutos(fecha);
  const inicio = paraMinutos(hora);
  const fim = inicio + SERVICOS[servico].duracao;
  const hoje = data === agora.data;

  if (hoje && agora.minutos >= fecho) {
    return {
      campo: "date",
      mensagem: "Já encerrámos por hoje. Escolha outra data.",
    };
  }
  if (inicio < abertura) {
    return { campo: "time", mensagem: `Neste dia abrimos às ${abre}.` };
  }
  if (fim > fecho) {
    return {
      campo: "time",
      mensagem: `Este serviço terminaria às ${deMinutos(fim)}, depois do encerramento (${fecha}).`,
    };
  }
  if (hoje && inicio <= agora.minutos) {
    return {
      campo: "time",
      mensagem: "Esse horário já passou. Escolha um horário posterior.",
    };
  }
  return null;
}

// Para preencher/desactivar as <option> do select de horário
export const horariosLivres = (servico, data) =>
  HORARIOS_DISPONIVEIS.filter((h) => !erroDeHorario(servico, data, h));
const obrigatorio = (msgVazio) =>
  z
    .string({ required_error: msgVazio, invalid_type_error: msgVazio })
    .trim()
    .min(1, msgVazio);

export const SchedulingSchema = z
  .object({
    service: obrigatorio("Selecione um serviço.").refine(temServico, {
      message: "Selecione um serviço válido.",
    }),

    professional: obrigatorio("Selecione um profissional.").refine(
      (p) => PROFISSIONAIS.includes(p),
      { message: "Selecione um profissional válido." },
    ),

    date: obrigatorio("Selecione uma data.")
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
      .refine(dataExiste, "Data inválida."),

    time: obrigatorio("Selecione um horário.").refine(
      (h) => HORARIOS_DISPONIVEIS.includes(h),
      { message: "Selecione um horário válido." },
    ),

    fullName: obrigatorio("Informe o seu nome.")
      .min(5, "Informe o nome completo.")
      .max(80, "Nome demasiado longo.")
      .regex(
        /^[A-Za-zÀ-ÿ]+(?:[ '-][A-Za-zÀ-ÿ]+)+$/,
        "Informe nome e apelido, apenas com letras.",
      ),

    phone: obrigatorio("Informe o telefone.")
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(
        z
          .string()
          .min(1, "Informe o telefone.")
          .regex(
            /^(\+244)?9[1-579]\d{7}$/,
            "Telefone inválido. Ex.: +244 923 456 789",
          ),
      )
      .transform((v) => (v.startsWith("+244") ? v : `+244${v}`)),
  })
  .superRefine((dados, ctx) => {
    if (
      !dados.service ||
      !dados.professional ||
      !dados.date ||
      !dados.time ||
      !dados.fullName ||
      !dados.phone
    ) {
      return;
    }

    const erro = erroDeHorario(dados.service, dados.date, dados.time);
    if (erro) {
      ctx.addIssue({
        code: "custom",
        path: [erro.campo],
        message: erro.mensagem,
      });
    }
  });