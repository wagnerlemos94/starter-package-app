import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { EnviarImagem } from "./EnviarImagem";
import { limiteMB, maxGaleria, urlImagemValida } from "../../schemas/imagemSchema";

export type ControleImagens = {
  nome: "capa" | "banner";
  capa: string;
  alterarCapa: (url: string) => void;
  trocar: (arquivo?: File) => void;
  previa: { capa: string; galeria: string[] };
  vagas: number;
  galeria?: {
    adicionar: (arquivos: File[]) => void;
    remover: (indice: number) => void;
  };
};

type Props = { imagens: ControleImagens; ocupado: boolean };

export function CampoImagens({ imagens, ocupado }: Props) {
  const { nome, capa, trocar, alterarCapa, galeria, vagas } = imagens;
  const previa = imagens.previa.capa !== capa ? imagens.previa.capa : undefined;
  const banner = nome === "banner";
  const complemento = banner ? "do banner" : "da capa";
  const interna = capa.startsWith("/") && urlImagemValida(capa);
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{banner ? "Banner" : "Capa"} (opcional)</Typography>
      {(previa || interna) && (
        <Box component="img" referrerPolicy="no-referrer" src={previa || capa} alt={"Prévia " + complemento}
          sx={{ width: "100%", height: 180, objectFit: "contain", borderRadius: 1, bgcolor: "action.hover" }}
        />
      )}
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        <EnviarImagem nome={nome} ocupado={ocupado} aplicar={([arquivo]) => trocar(arquivo)}
          substituir={!!(previa || capa)}
        />
        {(previa || capa) && (
          <Button type="button" disabled={ocupado} onClick={() => trocar()}>
            Remover {nome}
          </Button>
        )}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        JPEG, PNG ou WebP de até {limiteMB} MB. O envio ocorre ao salvar.
      </Typography>
      {!previa && !interna && (
        <TextField disabled={ocupado} label={"Ou use uma URL externa " + complemento}
          placeholder="https://" value={capa} onChange={(e) => alterarCapa(e.target.value)}
        />
      )}
      {galeria && (
        <Galeria controle={galeria} galeria={imagens.previa.galeria} vagas={vagas} ocupado={ocupado} />
      )}
    </Stack>
  );
}

function Galeria({ controle, galeria, vagas, ocupado }: {
  controle: NonNullable<ControleImagens["galeria"]>;
  galeria: string[];
  vagas: number;
  ocupado: boolean;
}) {
  return (
    <Stack component="section" aria-label="Galeria" spacing={1}>
      <Typography variant="subtitle2">Galeria</Typography>
      <Typography variant="caption" color={vagas < 0 ? "error" : "text.secondary"} aria-live="polite">
        {vagas < 0
          ? `Remova imagens até ficar com no máximo ${maxGaleria} para salvar.`
          : `${galeria.length} de ${maxGaleria} imagens · JPEG, PNG ou WebP · até ${limiteMB} MB por imagem`}
      </Typography>
      {galeria.length > 0 && (
        <Box sx={{ display: "grid", gap: 1.5,
          gridTemplateColumns: "repeat(auto-fill, minmax(min(125px, 100%), 1fr))" }}>
          {galeria.map((url, indice) => (
            <Stack key={indice + ":" + url}>
              <Box component="img" src={urlImagemValida(url) || url.startsWith("blob:") ? url : undefined} alt={`Imagem ${indice + 1} da galeria`}
                referrerPolicy="no-referrer"
                sx={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover",
                  bgcolor: "action.hover", borderRadius: 1 }} />
              <Button type="button" size="small" disabled={ocupado}
                onClick={() => controle.remover(indice)}
                aria-label={`Remover imagem ${indice + 1} da galeria`}>Remover</Button>
            </Stack>
          ))}
        </Box>
      )}
      <EnviarImagem vagas={vagas} ocupado={ocupado || vagas <= 0}
        aplicar={controle.adicionar}
      />
    </Stack>
  );
}
