import { useEffect, useRef, useState } from "react";
import { maxGaleria } from "../../schemas/imagemSchema";

type Local = { arquivo: File; url: string };
type Opcoes = {
  nome?: "capa" | "banner";
  capa: string;
  alterarCapa: (url: string) => void;
  galeria?: { urls: string[]; alterar: (urls: string[]) => void };
};

export function useImagens({ nome = "capa", capa, alterarCapa, galeria }: Opcoes) {
  const [principal, definir] = useState<Local>();
  const [fotos, listar] = useState<Local[]>([]);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const ativas = urls.current;
    return () => {
      for (const url of ativas) URL.revokeObjectURL(url);
      ativas.clear();
    };
  }, []);

  function local(arquivo: File) {
    const url = URL.createObjectURL(arquivo);
    urls.current.add(url);
    return { arquivo, url };
  }

  function liberar(item: Local) {
    URL.revokeObjectURL(item.url);
    urls.current.delete(item.url);
  }

  const salvas = galeria?.urls ?? [];
  const miniaturas = [...salvas, ...fotos.map((foto) => foto.url)];
  const vagas = maxGaleria - miniaturas.length;

  return {
    nome,
    capa: principal ? "" : capa,
    alterarCapa,
    previa: { capa: principal?.url ?? capa, galeria: miniaturas },
    arquivos: { capa: principal?.arquivo, galeria: fotos.map((foto) => foto.arquivo) },
    trocar(arquivo?: File) {
      if (principal) liberar(principal);
      definir(arquivo ? local(arquivo) : undefined);
      if (!arquivo) alterarCapa("");
    },
    vagas,
    galeria: galeria && {
      adicionar(arquivos: File[]) {
        if (arquivos.length <= vagas) listar([...fotos, ...arquivos.map(local)]);
      },
      remover(indice: number) {
        if (indice < salvas.length) {
          galeria.alterar(salvas.filter((_, i) => i !== indice));
          return;
        }
        const foto = fotos[indice - salvas.length];
        if (foto) {
          liberar(foto);
          listar(fotos.filter((item) => item !== foto));
        }
      },
    },
  };
}
