import {
  SchedulingSchema,
  SERVICOS,
  agoraEmLuanda,
  erroDeHorario,
  horariosLivres,
} from "../schema/scheduling.js";

const CAMPOS = ["service", "professional", "date", "time", "fullName", "phone"];

// Faça: ligar ao backend ou ao WhatsApp. Valide sempre também no servidor.
async function enviarAgendamento(dados) {
  console.log("Agendamento válido:", dados);
}

function obterElementoCampo(form, nome) {
  const encontrado = form.elements.namedItem(nome);
  if (!encontrado) return null;
  // Se houver duplicados no DOM, namedItem devolve RadioNodeList
  if (
    typeof RadioNodeList !== "undefined" &&
    encontrado instanceof RadioNodeList
  ) {
    return (
      Array.from(encontrado).find((el) => el instanceof HTMLElement) ?? null
    );
  }
  return encontrado;
}

function iniciar(form) {
  const campo = (nome) => obterElementoCampo(form, nome);
  const valor = (nome) => String(campo(nome)?.value ?? "");
  const serviceEl = campo("service");
  const professionalEl = campo("professional");
  const dateEl = campo("date");
  const timeEl = campo("time");
  const botao = form.querySelector('button[type="submit"]');
  const statusEl = document.getElementById("form-status");

  const temServico = (s) => Object.prototype.hasOwnProperty.call(SERVICOS, s);
  const formatoData = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);

  function mostrarErro(nome, mensagem = "") {
    const el = campo(nome);
    const erroEl = document.getElementById(`erro-${nome}`);
    if (erroEl) erroEl.textContent = mensagem;
    if (el) el.setAttribute("aria-invalid", mensagem ? "true" : "false");
  }

  function lerDados() {
    const dados = {};
    for (const nome of CAMPOS) {
      dados[nome] = valor(nome);
    }
    return dados;
  }

  function definirBloqueioCampos(bloqueado) {
    CAMPOS.forEach((nome) => {
      const el = campo(nome);
      if (el) el.disabled = bloqueado;
    });
    if (botao) botao.disabled = bloqueado;
    if (!bloqueado) {
      atualizarHorarios();
    }
  }

  // Valida tudo com o zod; mostra erros só nos campos pedidos
  function validar(alvos = CAMPOS) {
    const dados = lerDados();
    const resultado = SchedulingSchema.safeParse(dados);
    const erros = {};

    if (!resultado.success) {
      for (const issue of resultado.error.issues) {
        const nome = String(issue.path[0]);
        if (!erros[nome]) erros[nome] = issue.message;
      }

      if (!erros.service && !erros.date && !erros.time) {
        const e = erroDeHorario(dados.service, dados.date, dados.time);
        if (e && !erros[e.campo]) erros[e.campo] = e.mensagem;
      }
    }

    alvos.forEach((nome) => mostrarErro(nome, erros[nome] || ""));
    return resultado;
  }

  // Desactiva os horários que não servem para o serviço e a data escolhidos
  function atualizarHorarios() {
    if (!timeEl) return false;

    const servico = valor("service");
    const data = valor("date");
    const pronto = temServico(servico) && formatoData(data);
    const livres = pronto ? horariosLivres(servico, data) : null;

    Array.from(timeEl.options).forEach((opcao) => {
      if (opcao.value) {
        opcao.disabled = livres ? !livres.includes(opcao.value) : false;
      }
    });

    if (timeEl.options[0]) {
      timeEl.options[0].textContent =
        livres && livres.length === 0
          ? "Sem horários nesta data"
          : "Horário...";
    }

    // O horário já escolhido deixou de ser válido
    if (livres && timeEl.value && !livres.includes(timeEl.value)) {
      const e = erroDeHorario(servico, data, timeEl.value);
      timeEl.value = "";
      mostrarErro("time", e ? e.mensagem : "Escolha outro horário.");
      return true;
    }

    return false;
  }

  // Não permite escolher dias passados no calendário (hora de Luanda)
  if (dateEl) dateEl.setAttribute("min", agoraEmLuanda().data);

  // Serviço e data mudam os horários disponíveis
  ["service", "date"].forEach((nome) => {
    const el = campo(nome);
    if (!el) return;
    el.addEventListener("change", () => {
      const limpouHora = atualizarHorarios();
      const alvos = [nome];
      if (!limpouHora && valor("time")) {
        alvos.push("time");
      }
      validar(alvos);
    });
  });

  campo("professional")?.addEventListener("change", () =>
    validar(["professional"]),
  );
  campo("time")?.addEventListener("change", () => validar(["time"]));

  // Texto livre: valida ao sair do campo e revalida enquanto corrige se já tinha erro
  ["fullName", "phone"].forEach((nome) => {
    const el = campo(nome);
    if (!el) return;
    el.addEventListener("blur", () => validar([nome]));
    el.addEventListener("input", () => {
      if (el.getAttribute("aria-invalid") === "true") validar([nome]);
    });
  });

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (statusEl) statusEl.textContent = "";

    const dadosAtuais = lerDados();
    const algumVazio = CAMPOS.some((nome) => dadosAtuais[nome].trim() === "");

    atualizarHorarios();
    const resultado = validar();

    if (algumVazio || !resultado.success) {
      const primeiro = form.querySelector('[aria-invalid="true"]');
      if (primeiro) primeiro.focus();
      return;
    }

    definirBloqueioCampos(true);
    try {
      await enviarAgendamento(resultado.data); // telefone já normalizado (+244…)
      form.reset();
      if (serviceEl) serviceEl.value = "";
      if (professionalEl) professionalEl.value = "";
      if (timeEl) timeEl.value = "";
      if (dateEl) dateEl.setAttribute("min", agoraEmLuanda().data);
      CAMPOS.forEach((nome) => mostrarErro(nome));
      if (statusEl) {
        statusEl.textContent =
          "Pedido registado. Entraremos em contacto para confirmar.";
      }
    } catch (erro) {
      if (statusEl) {
        statusEl.textContent = "Não foi possível enviar. Tente novamente.";
      }
    } finally {
      definirBloqueioCampos(false);
    }
  });
}

const formAgendamento = document.getElementById("form-agendamento");
if (formAgendamento) iniciar(formAgendamento);
