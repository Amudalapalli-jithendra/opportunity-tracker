export async function request<T>(
  url: string,
  options?: RequestInit
): Promise<T> {

  const response = await fetch(url, options);

  if (!response.ok) {

    const body = await response.json().catch(() => ({}));

    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : "Unable to complete the request."
    );

  }

  return (
    response.status === 204
      ? undefined
      : await response.json()
  ) as T;
}