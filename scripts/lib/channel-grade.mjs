// Channel grading — decide whether a failing channel is worth an issue.
//
// Why this exists: a package ships the SAME artifact on several routes
// (direct + one or more CN accelerator gateways, and the client has route
// switching + a slow-channel breaker). Measuring red on one accelerator while
// the direct route and another accelerator serve byte-identical content does
// NOT mean the app is uninstallable — it means one route lost a race. Filing a
// daily issue for that is alert fatigue on top of a healthy registry (issue
// #310: ghfast aborted a 36 MiB archive while direct + gh-proxy measured it
// fine).
//
// Rules (per package, over that package's channel results):
//
//   1. content verdict (digest/size mismatch) → always a drift (issue).
//      The fetch worked and returned the WRONG bytes: that is a content — or
//      tampering — signal, never a route redundancy story.
//   2. direct ✓ and ≥1 proxy ✓ → every failing fetch/measurement is a WARNING.
//      (reported in the job summary + probe-warnings.json, never as an issue)
//   3. direct ✓ but every declared proxy ✗ → drift (issue). CN users have no
//      route left; that is the real problem this check exists for.
//   4. direct ✗ → drift (issue), unchanged behaviour (global users affected),
//      regardless of how the proxies did.
//   5. package with no direct channel: same redundancy logic on the proxies
//      (≥1 proxy ✓ → warning; all ✗ → issue — nothing is installable).
//   6. nothing passes at all → everything is a drift (rule 2/5 can't fire).

export const VERDICT_HEALTHY = 'healthy';
export const VERDICT_REDUNDANT_ROUTE = 'redundant-route';
export const VERDICT_DIRECT_DOWN = 'direct-down';
export const VERDICT_NO_PROXY = 'no-proxy';
export const VERDICT_PROXY_ONLY_DOWN = 'proxy-only-down';
export const VERDICT_CONTENT = 'content';

/**
 * @param {{kind:'direct'|'proxy', ok:boolean, content?:boolean}[]} results
 *   one entry per declared channel of ONE package; `content` marks a failure
 *   that was a content verdict (wrong/mis-sized bytes) rather than a
 *   fetch/measurement failure.
 * @returns {{verdict:string, drifts:object[], warnings:object[], note:string,
 *            direct:{declared:boolean, ok:boolean},
 *            proxies:{declared:number, ok:number}}}
 */
export function gradeChannelResults(results = []) {
  const list = results.filter(Boolean);
  const directDeclared = list.some((r) => r.kind === 'direct');
  const directOk = list.some((r) => r.kind === 'direct' && r.ok);
  const proxyList = list.filter((r) => r.kind === 'proxy');
  const proxiesOk = proxyList.filter((r) => r.ok).length;
  const note = `${directOk ? 'direct ✓' : 'direct ✗'} / ${proxiesOk}/${proxyList.length} proxy ✓`;

  const failures = list.filter((r) => !r.ok);
  if (failures.length === 0) {
    return {
      verdict: VERDICT_HEALTHY, drifts: [], warnings: [], note,
      direct: { declared: directDeclared, ok: directOk },
      proxies: { declared: proxyList.length, ok: proxiesOk },
    };
  }

  const contentFailures = failures.filter((r) => r.content);
  const fetchFailures = failures.filter((r) => !r.content);

  let demote = false;
  let verdict;
  if (fetchFailures.length === 0) {
    verdict = VERDICT_CONTENT;
  } else if (directOk && proxiesOk >= 1) {
    demote = true; verdict = VERDICT_REDUNDANT_ROUTE;
  } else if (directDeclared && !directOk) {
    verdict = VERDICT_DIRECT_DOWN;
  } else if (!directDeclared) {
    demote = proxiesOk >= 1;
    verdict = demote ? VERDICT_REDUNDANT_ROUTE : VERDICT_PROXY_ONLY_DOWN;
  } else {
    // direct is fine but every accelerator is red
    verdict = VERDICT_NO_PROXY;
  }

  return {
    verdict,
    drifts: [...contentFailures, ...(demote ? [] : fetchFailures)],
    warnings: demote ? fetchFailures : [],
    note,
    direct: { declared: directDeclared, ok: directOk },
    proxies: { declared: proxyList.length, ok: proxiesOk },
  };
}
