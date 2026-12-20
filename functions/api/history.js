export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  const address = params.get("address"),
    chainid = params.get("chain");
  if (
    !/^0x[a-f0-9]{40}$/i.test(address) ||
    !["1", "11155111"].includes(chainid)
  )
    return new Response(null, { status: 400 });
  if (!env.ETHERSCAN_API_KEY) return new Response(null, { status: 503 });
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer "))
    return new Response(null, { status: 401 });
  const check = await fetch(
    "https://eltpdhttdrwpeajncvtq.supabase.co/rest/v1/rpc/active_member",
    {
      method: "POST",
      headers: {
        authorization,
        apikey: "sb_publishable_mt20wguPn9b4EvuE0_qwhg_A7Z0bxxw",
        "Content-Type": "application/json",
      },
      body: "{}",
    },
  );
  if (!check.ok || (await check.json()) !== true)
    return new Response(null, { status: 403 });
  const query = new URLSearchParams({
    chainid,
    address,
    module: "account",
    action: "txlist",
    page: 1,
    offset: 20,
    sort: "desc",
    apikey: env.ETHERSCAN_API_KEY,
  });
  const result = await fetch("https://api.etherscan.io/v2/api?" + query, {
    cf: { cacheTtl: 45, cacheEverything: true },
  })
    .then((r) => r.json())
    .catch(() => null);
  if (!Array.isArray(result?.result))
    return new Response(null, { status: 502 });
  return Response.json(
    result.result.map(({ hash, from, to, timeStamp, value, isError }) => ({
      hash,
      from,
      to,
      timeStamp,
      value,
      isError,
    })),
    { headers: { "Cache-Control": "private,max-age=45" } },
  );
}
