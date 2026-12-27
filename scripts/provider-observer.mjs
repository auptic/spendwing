// Keep URLs, prompt content, provider responses, and error messages outside telemetry.
export async function measure(operation, model, work) {
  const dsn = process.env.SENTRY_DSN ?? process.env.VITE_SENTRY_DSN;
  if (!dsn) return work();
  const sdk = await import("@sentry/node");
  if (!sdk.getClient())
    sdk.init({
      dsn,
      defaultIntegrations: false,
      tracesSampleRate: 1,
      tracePropagationTargets: [],
      environment: "development",
      maxBreadcrumbs: 0,
      beforeSend: () => null,
      beforeSendLog: () => null,
    });
  const start = Date.now();
  const attributes = { model, operation };
  const span = sdk.startInactiveSpan({
    name: "hedra." + operation,
    op: "provider.request",
    attributes,
  });
  try {
    const data = await work();
    const tokens = data?.usage?.total_tokens;
    if (Number.isSafeInteger(tokens) && tokens >= 0) {
      span.setAttribute("gen_ai.usage.total_tokens", tokens);
      sdk.metrics.distribution("spendwing.provider.tokens", tokens, {
        attributes,
      });
    }
    span.setStatus({ code: 1 });
    return data;
  } catch (error) {
    span.setStatus({ code: 2 });
    throw error;
  } finally {
    span.end();
    sdk.metrics.distribution(
      "spendwing.provider.duration",
      Date.now() - start,
      { unit: "millisecond", attributes },
    );
    await sdk.flush(2000).catch(() => false);
  }
}
