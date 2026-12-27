declare const BUILD_VERSION: string | undefined;

/** Which build of the game this is. The production server fills it in. */
export const version = typeof BUILD_VERSION === "string" ? BUILD_VERSION : "dev";
