export function signInUrlForRequest(requestUrl: string, returnPath: string): string {
    const signInUrl = new URL("/sign-in", requestUrl);
    const safeReturnPath =
        returnPath.startsWith("/") && !returnPath.startsWith("//")
            ? returnPath
            : "/dashboard";
    signInUrl.searchParams.set("redirect_url", safeReturnPath);
    return signInUrl.toString();
}
