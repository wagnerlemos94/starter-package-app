import { useState } from "react";
import { Alert, Button, Stack } from "@mui/material";
import { validarArquivo, formatos } from "../../schemas/imagemSchema";

type Props = {
  ocupado: boolean;
  aplicar: (arquivos: File[]) => void;
  vagas?: number;
  substituir?: boolean;
  nome?: string;
};

export function EnviarImagem({ ocupado, aplicar, vagas, substituir, nome = "capa" }: Props) {
  const [erro, avisar] = useState("");
  const multipla = vagas !== undefined;
  return (
    <Stack sx={{ alignItems: "flex-start" }} spacing={1}>
      <Button component="label" variant="outlined" disabled={ocupado}>
        {multipla ? "Adicionar imagens à galeria" : substituir ? "Trocar " + nome : "Selecionar " + nome}
        <input hidden type="file" multiple={multipla} disabled={ocupado} accept={formatos.join(",")}
          onChange={(event) => {
            const arquivos = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (!arquivos.length) return;
            if (arquivos.length > (vagas ?? 1)) {
              avisar(vagas === 1 ? "Só há espaço para mais uma imagem." : `Selecione até ${vagas} imagens.`);
              return;
            }
            try {
              arquivos.forEach(validarArquivo);
              avisar("");
              aplicar(arquivos);
            } catch (e) {
              avisar(e instanceof Error ? e.message : "Imagem inválida.");
            }
          }}
        />
      </Button>
      {erro && <Alert severity="error">{erro}</Alert>}
    </Stack>
  );
}
