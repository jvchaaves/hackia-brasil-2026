import assert from "node:assert/strict";
import test from "node:test";
import { escolha, escolherHorario, normalizar } from "../../src/whatsapp/escolher-horario.ts";

const agora = new Date("2026-11-29T01:30:00Z"); // sábado à noite em Brasília
const fuso = "America/Sao_Paulo";
const sabado = "2026-11-28T22:00:00Z";
const domingo = "2026-11-29T22:00:00Z";
const domingoMeia = "2026-11-29T22:30:00Z";
const opcoes = [domingo, domingoMeia];
const escolher = (texto, oferecidos = opcoes) => escolherHorario(texto, oferecidos, fuso, agora);

test("confirma o horário por texto em português", () => {
  assert.equal(escolher("Pode ser amanhã às 19h?"), domingo);
  assert.equal(escolher("O das 19h30"), domingoMeia);
  assert.equal(escolher("19:30 funciona pra mim."), domingoMeia);
  assert.equal(escolher("às 19 de domingo"), domingo);
  assert.equal(escolher("Confirmo dia 29/11 às 19 horas"), domingo);
  assert.equal(escolher("Opção 2"), domingoMeia);
});

test("quando a hora se repete, exige dia correspondente no fuso da escola", () => {
  const doisDias = [sabado, domingo];
  assert.equal(escolher("Às 19h", doisDias), undefined);
  assert.equal(escolher("Hoje às 19h", doisDias), sabado);
  assert.equal(escolher("As 19h amanhã", doisDias), domingo);
  assert.equal(escolher("Segunda-feira às 19h", doisDias), undefined);
  assert.equal(escolher("dia 29/11/2026 às 19h", doisDias), domingo);
});

test("interpreta maiúsculas e pontuação de conversa sem alterar datas ou horas", () => {
  assert.equal(normalizar('  “SIM,pode ser... esse assunto!”  '), "sim pode ser esse assunto");
  assert.equal(normalizar("REVOGAR, CONSENTIMENTO?!"), "revogar consentimento");
  assert.equal(escolha("OpÇãO: 2?!"), 1);
  assert.equal(escolher("SIM,PODE SER, AMANHÃ, ÀS 19H?!"), domingo);
  assert.equal(escolher("CONFIRMO: DIA 29/11/2026, ÀS 19:30."), domingoMeia);
  assert.equal(escolher("CONFIRMO: 2026-11-29, ÀS 19:30."), domingoMeia);
});

test("não confirma frases ambíguas, horários indisponíveis ou malformados", () => {
  for (const texto of [
    "Não pode ser às 19h", "Tenho prova às 19h", "19h ou 19h30", "amanhã",
    "Prefiro às 20h", "Pode ser hoje às 19h?", "1:99", "às 19:99", "às 19:300", "27h", "3",
    "Não, às 19h.", "19h, 19h30", "Às 19.30", "Às 19:", "Opção -2", "+2", "2/3", "2/", "2,0",
  ]) assert.equal(escolher(texto), undefined, texto);
});
