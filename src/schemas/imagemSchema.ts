import { z } from "zod";

export const maxGaleria = 5;
export const limiteMB = 5;
export const limiteImagem = limiteMB * 1024 * 1024;
export const formatos = ["image/jpeg", "image/png", "image/webp"];

const referencia = z.union([
  z.url({ protocol: /^https$/ }).max(2048),
  z.string().max(2048).regex(/^\/(?![\\/])[^\\\s]+$/),
]);

export function urlImagemValida(url: string) {
  return referencia.safeParse(url).success;
}

export function validarArquivo(arquivo: File) {
  if (!formatos.includes(arquivo.type) || !arquivo.size || arquivo.size > limiteImagem)
    throw new Error(`Selecione uma imagem JPEG, PNG ou WebP de até ${limiteMB} MB.`);
}
