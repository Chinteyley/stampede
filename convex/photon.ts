// iMessage in and out through Photon: text Stampede a URL, get the verdict back.
import { PhotonComponent } from "@photon-ai/convex";
import { components, internal } from "./_generated/api";

// The explicit type breaks a circular inference with convex/imessage.ts.
export const photon: PhotonComponent = new PhotonComponent(components.photon, {
  onTurn: internal.imessage.respond,
});
