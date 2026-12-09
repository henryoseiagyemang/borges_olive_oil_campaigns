/** A media problem the participant can act on (shown verbatim in the UI). */
export class MediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaError";
  }
}
