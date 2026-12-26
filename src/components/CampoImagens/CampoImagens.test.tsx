import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { CampoImagens } from "./index";
import { useImagens } from "../../features/arquivo/useImagens";
import { limiteImagem, validarArquivo, urlImagemValida } from "../../schemas/imagemSchema";

function Editor({ urls }: { urls?: string[] }) {
  const imagens = useImagens({
    nome: urls ? "capa" : "banner",
    capa: "/midia/foto.webp",
    alterarCapa: vi.fn(),
    galeria: urls && { urls, alterar: vi.fn() },
  });
  return <CampoImagens imagens={imagens} ocupado={false} />;
}

it("mostra um banner sem galeria nem campo para o caminho interno", () => {
  const html = renderToStaticMarkup(<Editor />);
  expect(html).toContain('src="/midia/foto.webp"');
  expect(html).toContain("Trocar banner");
  expect(html).not.toContain("Adicionar imagens");
  expect(html).not.toContain('value="/midia/foto.webp"');
});

it("mostra as miniaturas e desativa a seleção múltipla quando a galeria está cheia", () => {
  const urls = Array.from({ length: 5 }, (_, i) => "/midia/" + i);
  const html = renderToStaticMarkup(<Editor urls={urls} />);
  expect(html).toContain("5 de 5 imagens");
  expect(html).toContain('src="/midia/4"');
  expect(html).toMatch(/<input[^>]*multiple[^>]*disabled/);
  expect(html).toContain("Remover imagem 5 da galeria");
});

it("aceita o tamanho máximo e rejeita excesso, vazio e tipo inválido", () => {
  const foto = (size: number, type = "image/png") => new File([new Uint8Array(size)], "foto.png", { type });
  expect(() => validarArquivo(foto(limiteImagem))).not.toThrow();
  for (const arquivo of [foto(0), foto(limiteImagem + 1), foto(2, "text/html")])
    expect(() => validarArquivo(arquivo)).toThrow("Selecione uma imagem");
});

it("aceita referências internas e HTTPS e rejeita caminhos ambíguos", () => {
  for (const url of ["/midia/foto", "https://exemplo.org/foto.jpg"]) expect(urlImagemValida(url)).toBe(true);
  for (const url of ["//outro.host/foto", "http://exemplo.org", "javascript:alert(1)", ""])
    expect(urlImagemValida(url)).toBe(false);
});
