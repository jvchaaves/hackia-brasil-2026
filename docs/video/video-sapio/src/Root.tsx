import React from "react";
import { Composition } from "remotion";
import { DemoSapio, DURACAO_TOTAL } from "./Video";
import { DURACAO_GIF, GifSapio } from "./Gif";
import { FPS } from "./roteiro";

export const Root: React.FC = () => (
  <>
    <Composition id="DemoSapio" component={DemoSapio} durationInFrames={DURACAO_TOTAL} fps={FPS} width={1920} height={1080} />
    <Composition id="GifSapio" component={GifSapio} durationInFrames={DURACAO_GIF} fps={FPS} width={1920} height={1080} />
  </>
);
