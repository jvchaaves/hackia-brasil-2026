import React from "react";
import { Composition } from "remotion";
import { DemoSapio, DURACAO_TOTAL } from "./Video";
import { FPS } from "./roteiro";

export const Root: React.FC = () => (
  <Composition id="DemoSapio" component={DemoSapio} durationInFrames={DURACAO_TOTAL} fps={FPS} width={1920} height={1080} />
);
