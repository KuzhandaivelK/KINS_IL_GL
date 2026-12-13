import { chatbotRepository, ChatbotActor } from '../repositories/chatbotRepository';
import { portalRepository } from '../repositories/portalRepository';
import { workflowAuthService } from './workflowAuthService';
import { getSystemCurrency } from '../config/currency';

export interface ChatbotActionLink {
  label: string;
  path?: string;
  tab?: string;
}

export interface ChatbotCard {
  title: string;
  subtitle?: string;
  items: { label: string; value: string }[];
}

export interface ChatbotReply {
  sessionId: number;
  messageId: number;
  reply: string;
  intent: string;
  aiMode: 'GEMINI_AI' | 'SMART_DB';
  cards: ChatbotCard[];
  actions: ChatbotActionLink[];
  suggestions: string[];
}

function fmtMoney(n: number | null | undefined, ccy: string): string {
  return `${ccy} ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getRoleQuickPrompts(portalType: 'CORE' | 'B2B' | 'B2C', userRole: string): string[] {
  if (portalType === 'B2C') {
    return [
      'Show my active policies',
      'When is my next premium due?',
      'Show my claims status',
      'What life plans are available?'
    ];
  }
  if (portalType === 'B2B') {
    return [
      'Show my business & commissions summary',
      'List my active policies',
      'Check overdue customer premiums',
      'Show available products'
    ];
  }
  const role = (userRole || 'ADMIN').toUpperCase();
  if (role.includes('UW')) {
    return [
      'Show my pending approvals',
      'Portfolio overview summary',
      'Check overdue premiums',
      'Show available products'
    ];
  }
  return [
    'Portfolio overview summary',
    'Show my pending approvals',
    'Check overdue premiums',
    'Show available products'
  ];
}

async function callGeminiIfConfigured(params: {
  actor: ChatbotActor;
  userMessage: string;
  groundedContext: Record<string, any>;
  fallbackReply: string;
  ccy: string;
}): Promise<{ text: string; usedGemini: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { text: params.fallbackReply, usedGemini: false };
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemPrompt = [
    `You are the KINSURE LIFE AI Assistant for the ${params.actor.portalType} portal.`,
    `Authenticated User: ${params.actor.userName} (Role: ${params.actor.userRole}).`,
    `System Currency: ${params.ccy}. NEVER use $ symbol — always use ${params.ccy}.`,
    `NEVER mention internal database vendor names or internal package names.`,
    `STRICT SECURITY RULE: Answer ONLY using the grounded data provided below for this user's role and portal. Never invent policy numbers, amounts, or data from other customers/organizations.`,
    `Keep your answer concise, friendly, accurate, and easy to read in 2-5 short sentences or bullet points.`
  ].join('\n');

  const promptText = [
    systemPrompt,
    ``,
    `User Question: ${params.userMessage}`,
    ``,
    `Grounded Live System Data:`,
    JSON.stringify(params.groundedContext, null, 2)
  ].join('\n');

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 450 }
      })
    });
    if (!resp.ok) {
      return { text: params.fallbackReply, usedGemini: false };
    }
    const json: any = await resp.json();
    const candidate = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (candidate && String(candidate).trim()) {
      return { text: String(candidate).trim(), usedGemini: true };
    }
    return { text: params.fallbackReply, usedGemini: false };
  } catch {
    return { text: params.fallbackReply, usedGemini: false };
  }
}

export const chatbotService = {
  async processMessage(actor: ChatbotActor, rawMessage: string): Promise<ChatbotReply> {
    const message = String(rawMessage || '').trim();
    if (!message) {
      throw new Error('Message cannot be empty.');
    }

    const sessionId = await chatbotRepository.getOrCreateActiveSession(actor);
    await chatbotRepository.saveMessage({
      sessionId,
      sender: 'USER',
      messageText: message
    });

    const ccy = (await getSystemCurrency()).code;
    const lower = message.toLowerCase();
    const cards: ChatbotCard[] = [];
    const actions: ChatbotActionLink[] = [];
    let intent = 'GENERAL_HELP';
    let fallbackReply = '';
    const groundedContext: Record<string, any> = {
      portal: actor.portalType,
      role: actor.userRole,
      currency: ccy
    };

    // -------------------------------------------------------------------------
    // 1. ENTITY LOOKUPS (Policy No, Proposal No, Customer Code)
    // -------------------------------------------------------------------------
    const polMatch = message.match(/\b(POL-[A-Z0-9\-]+)\b/i);
    const propMatch = message.match(/\b(PRP-[A-Z0-9\-]+)\b/i);
    const custMatch = message.match(/\b(CUST[A-Z0-9\-]+)\b/i);

    if (polMatch) {
      intent = 'POLICY_LOOKUP';
      const polNo = polMatch[1].toUpperCase();
      const pol = await chatbotRepository.lookupPolicyScoped(polNo, actor);
      groundedContext.policyLookup = pol || { notFoundOrUnauthorized: polNo };

      if (!pol) {
        fallbackReply = `I couldn't find policy **${polNo}** within your authorized ${actor.portalType} account scope. Please verify the policy number.`;
      } else {
        fallbackReply = `Here are the live details for policy **${pol.POL_NO}** (${pol.PROD_NAME}) — currently **${pol.POL_STATUS}**.`;
        cards.push({
          title: `Policy ${pol.POL_NO}`,
          subtitle: `${pol.PROD_NAME} • ${pol.POL_STATUS}`,
          items: [
            { label: 'Life Assured', value: pol.PAS_NAME || '—' },
            { label: 'Sum Assured', value: fmtMoney(pol.SUM_ASSURED, ccy) },
            { label: 'Installment Premium', value: `${fmtMoney(pol.INSTALLMENT_PREM, ccy)} (${pol.POL_PAY_FREQ})` },
            { label: 'Total Paid', value: fmtMoney(pol.TOTAL_PREM_PAID, ccy) },
            { label: 'Next Due Date', value: pol.NEXT_DUE_DATE || '—' },
            { label: 'Maturity Date', value: pol.MATURITY_DATE || '—' }
          ]
        });
        if (actor.portalType === 'CORE') {
          actions.push({ label: 'Open Policy Management', path: '/policy-administration' });
        } else if (actor.portalType === 'B2B') {
          actions.push({ label: 'Open Premium Statement', tab: 'STATEMENT' });
        } else {
          actions.push({ label: 'View My Policies', tab: 'POLICIES' });
        }
      }
    } else if (propMatch) {
      intent = 'PROPOSAL_LOOKUP';
      const propNo = propMatch[1].toUpperCase();
      const prop = await chatbotRepository.lookupProposalScoped(propNo, actor);
      groundedContext.proposalLookup = prop || { notFoundOrUnauthorized: propNo };

      if (!prop) {
        fallbackReply = `I couldn't find proposal **${propNo}** within your authorized ${actor.portalType} scope.`;
      } else {
        fallbackReply = `Proposal **${prop.PROP_NO}** for **${prop.PAS_NAME || 'Life Assured'}** (${prop.PROD_NAME}) is currently **${prop.PROP_STATUS}**.`;
        cards.push({
          title: `Proposal ${prop.PROP_NO}`,
          subtitle: `${prop.PROD_NAME} • ${prop.PROP_STATUS}`,
          items: [
            { label: 'Life Assured', value: prop.PAS_NAME || '—' },
            { label: 'Sum Assured', value: fmtMoney(prop.SUM_ASSURED, ccy) },
            { label: 'Policy Term', value: `${prop.PROP_TERM} Years (${prop.PROP_PAY_FREQ})` },
            { label: 'Created On', value: prop.CREATED_ON || '—' }
          ]
        });
        if (actor.portalType === 'CORE') {
          actions.push({ label: 'Open Proposal Entry', path: '/individual-life/proposal' });
        }
      }
    } else if (custMatch && actor.portalType === 'CORE') {
      intent = 'CUSTOMER_LOOKUP';
      const custCode = custMatch[1].toUpperCase();
      const cust = await chatbotRepository.lookupCustomerCore(custCode);
      groundedContext.customerLookup = cust || { notFound: custCode };

      if (!cust) {
        fallbackReply = `Customer **${custCode}** was not found in Customer Master.`;
      } else {
        fallbackReply = `Customer **${cust.CUST_CODE}** — **${cust.CUST_NAME}** (KYC: **${cust.KYC_STATUS}**).`;
        cards.push({
          title: `${cust.CUST_CODE} — ${cust.CUST_NAME}`,
          subtitle: `KYC Status: ${cust.KYC_STATUS}`,
          items: [
            { label: 'DOB', value: cust.DOB || '—' },
            { label: 'Mobile', value: cust.CUST_MOBILE || '—' },
            { label: 'Email', value: cust.CUST_EMAIL || '—' },
            { label: 'KYC ID', value: cust.KYC_ID_NUMBER ? `${cust.KYC_ID_TYPE}: ${cust.KYC_ID_NUMBER}` : 'Not Captured' }
          ]
        });
        actions.push({ label: 'Open Customers & KYC', path: '/administration/customers' });
      }
    }
    // -------------------------------------------------------------------------
    // 2. B2C CUSTOMER PORTAL INTENTS
    // -------------------------------------------------------------------------
    else if (actor.portalType === 'B2C') {
      const dash = await portalRepository.getB2CDashboard(actor.custAuthId || 0, actor.email || '');

      if (lower.includes('due') || lower.includes('overdue') || lower.includes('statement') || lower.includes('premium') || lower.includes('pay')) {
        intent = 'B2C_PREMIUM_DUE';
        const dues = await chatbotRepository.getOverdueOrDuePremiumsScoped(actor);
        groundedContext.upcomingPremiums = dues;
        if (dues.length === 0) {
          fallbackReply = `Great news, ${actor.userName}! You have no pending or overdue premium installments right now.`;
        } else {
          const next = dues[0];
          fallbackReply = `Your next premium installment is **${fmtMoney(next.AMOUNT, ccy)}** for policy **${next.POL_NO}**, due on **${next.DUE_DATE}** (${next.DUE_STATUS}). You have ${dues.length} upcoming/due installment(s) scheduled.`;
          cards.push({
            title: 'Upcoming / Due Premiums',
            items: dues.slice(0, 4).map((d) => ({
              label: `${d.POL_NO} (Inst #${d.INSTALLMENT_NO})`,
              value: `${fmtMoney(d.AMOUNT, ccy)} • Due ${d.DUE_DATE} (${d.DUE_STATUS})`
            }))
          });
        }
        actions.push({ label: 'Open Premium Statement', tab: 'STATEMENT' });
      } else if (lower.includes('claim')) {
        intent = 'B2C_CLAIMS';
        groundedContext.claims = dash.claims;
        if (!dash.claims || dash.claims.length === 0) {
          fallbackReply = `You currently have no registered claims on file. If you need to intimate a claim, you can do so directly from the Claims tab.`;
        } else {
          fallbackReply = `You have **${dash.claims.length}** claim(s) on record. Latest claim: **${dash.claims[0].CLAIM_NO}** (${dash.claims[0].CLAIM_STATUS}).`;
          cards.push({
            title: 'My Claims',
            items: dash.claims.slice(0, 4).map((c: any) => ({
              label: `${c.CLAIM_NO} (${c.POL_NO})`,
              value: `${c.CLAIM_STATUS} • ${fmtMoney(c.CLAIMED_AMOUNT, ccy)}`
            }))
          });
        }
        actions.push({ label: 'Open Claims', tab: 'CLAIMS' });
      } else if (lower.includes('product') || lower.includes('plan') || lower.includes('quote') || lower.includes('buy')) {
        intent = 'PRODUCTS_GUIDE';
        const products = await chatbotRepository.getActiveProductsSummary(6);
        groundedContext.products = products;
        fallbackReply = `We currently offer **${products.length}+** active life insurance plans. You can run an instant **Quick Quote** and Benefit Illustration right from your portal.`;
        cards.push({
          title: 'Available Life Plans',
          items: products.map((p: any) => ({
            label: `${p.PROD_CODE} — ${p.PROD_NAME}`,
            value: `SA: ${fmtMoney(p.MIN_SA, ccy)} – ${fmtMoney(p.MAX_SA, ccy)}`
          }))
        });
        actions.push({ label: 'Open Quick Quote', tab: 'QUICK_QUOTE' });
      } else {
        intent = 'B2C_MY_POLICIES';
        groundedContext.kpis = dash.kpis;
        groundedContext.policies = dash.policies.slice(0, 5);
        fallbackReply = `Hello **${actor.userName}**! You have **${dash.kpis.totalActivePolicies}** active policy/policies (Total Coverage: **${fmtMoney(dash.kpis.totalSumAssured, ccy)}**, Total Paid: **${fmtMoney(dash.kpis.totalPremiumPaid, ccy)}**). Ask me about a specific policy number (e.g. \`POL-...\`), upcoming premiums, claims, or Quick Quotes!`;
        if (dash.policies.length > 0) {
          cards.push({
            title: 'My Policies Summary',
            items: dash.policies.slice(0, 4).map((p: any) => ({
              label: `${p.POL_NO} (${p.PROD_NAME})`,
              value: `${p.POL_STATUS} • ${fmtMoney(p.SUM_ASSURED, ccy)}`
            }))
          });
        }
        actions.push({ label: 'View My Policies', tab: 'POLICIES' }, { label: 'Premium Statement', tab: 'STATEMENT' });
      }
    }
    // -------------------------------------------------------------------------
    // 3. B2B PARTNER / AGENT PORTAL INTENTS
    // -------------------------------------------------------------------------
    else if (actor.portalType === 'B2B') {
      const dash = await portalRepository.getB2BDashboard(actor.orgId || 0);

      if (lower.includes('commission') || lower.includes('earning') || lower.includes('payout')) {
        intent = 'B2B_COMMISSIONS';
        groundedContext.commissions = dash.commissions.slice(0, 6);
        groundedContext.commissionPayable = dash.kpis.commissionPayable;
        fallbackReply = `Total commission payable for **${dash.organization.ORG_NAME}** is **${fmtMoney(dash.kpis.commissionPayable, ccy)}** across **${dash.commissions.length}** commission record(s) (covering both B2B Portal and Life Core business).`;
        if (dash.commissions.length > 0) {
          cards.push({
            title: 'Recent Commissions',
            items: dash.commissions.slice(0, 5).map((c: any) => ({
              label: `${c.COMM_NO} (${c.POL_NO})`,
              value: `${fmtMoney(c.TOTAL_COMM_AMOUNT, ccy)} • ${c.STATUS}`
            }))
          });
        }
        actions.push({ label: 'View Commissions', tab: 'COMMISSIONS' });
      } else if (lower.includes('overdue') || lower.includes('due') || lower.includes('statement') || lower.includes('premium')) {
        intent = 'B2B_PREMIUM_STATEMENT';
        const dues = await chatbotRepository.getOverdueOrDuePremiumsScoped(actor);
        groundedContext.customerDuePremiums = dues;
        if (dues.length === 0) {
          fallbackReply = `All customer policies under **${dash.organization.ORG_NAME}** are up to date with no overdue installments.`;
        } else {
          const overdueCount = dues.filter((d) => d.DUE_STATUS === 'OVERDUE').length;
          fallbackReply = `Found **${dues.length}** upcoming/overdue customer installment(s) (${overdueCount} overdue) under your book of business.`;
          cards.push({
            title: 'Customer Premiums Due',
            items: dues.slice(0, 5).map((d) => ({
              label: `${d.POL_NO} — ${d.INSURED_NAME}`,
              value: `${fmtMoney(d.AMOUNT, ccy)} • ${d.DUE_DATE} (${d.DUE_STATUS})`
            }))
          });
        }
        actions.push({ label: 'Open Premium Statement', tab: 'STATEMENT' });
      } else if (lower.includes('product') || lower.includes('plan') || lower.includes('quote')) {
        intent = 'PRODUCTS_GUIDE';
        const products = await chatbotRepository.getActiveProductsSummary(6);
        groundedContext.products = products;
        fallbackReply = `Here are the active Individual Life products available for quoting and Benefit Illustrations in the B2B Portal.`;
        cards.push({
          title: 'Active Products',
          items: products.map((p: any) => ({
            label: `${p.PROD_CODE} — ${p.PROD_NAME}`,
            value: `SA: ${fmtMoney(p.MIN_SA, ccy)} – ${fmtMoney(p.MAX_SA, ccy)}`
          }))
        });
        actions.push({ label: 'Open IL Quick Quote', tab: 'QUICK_QUOTE' });
      } else {
        intent = 'B2B_OVERVIEW';
        groundedContext.kpis = dash.kpis;
        groundedContext.recentPolicies = dash.policies.slice(0, 5);
        fallbackReply = `Here is the live business snapshot for **${dash.organization.ORG_NAME}** (${actor.userName}): **${dash.kpis.totalPoliciesIssued}** policies issued (**${dash.kpis.inForcePolicies}** in-force), Total Business **${fmtMoney(dash.kpis.totalBusinessGenerated, ccy)}**, Premium Collected **${fmtMoney(dash.kpis.totalPremiumCollected, ccy)}**, Commission Payable **${fmtMoney(dash.kpis.commissionPayable, ccy)}**.`;
        cards.push({
          title: `Partner Summary — ${dash.organization.ORG_NAME}`,
          items: [
            { label: 'Total Business Generated', value: fmtMoney(dash.kpis.totalBusinessGenerated, ccy) },
            { label: 'Active / Total Policies', value: `${dash.kpis.inForcePolicies} / ${dash.kpis.totalPoliciesIssued}` },
            { label: 'Pending Proposals', value: String(dash.kpis.pendingProposals) },
            { label: 'Commission Payable', value: fmtMoney(dash.kpis.commissionPayable, ccy) }
          ]
        });
        actions.push({ label: 'View Policies', tab: 'POLICIES' }, { label: 'Open Quick Quote', tab: 'QUICK_QUOTE' });
      }
    }
    // -------------------------------------------------------------------------
    // 4. LIFE CORE SYSTEM INTENTS (Role-Aware)
    // -------------------------------------------------------------------------
    else {
      if (lower.includes('workbasket') || lower.includes('pending approval') || lower.includes('my task') || lower.includes('approve')) {
        intent = 'CORE_WORKBASKET';
        const wb = await workflowAuthService.getWorkbasket(actor.userId, actor.userRole);
        groundedContext.workbasket = wb;
        fallbackReply = `You (**${actor.userRole}**) currently have **${wb.totalPending}** item(s) waiting in your Workbasket: **${wb.proposalsCount}** Proposal(s), **${wb.policiesCount}** Policy Approval(s), **${wb.claimsCount}** Claim(s), and **${wb.reinsuranceCount}** Reinsurance item(s).`;
        cards.push({
          title: `My Workbasket (${actor.userRole})`,
          items: [
            { label: 'Proposals Pending UW', value: String(wb.proposalsCount) },
            { label: 'Policies Pending Approval', value: String(wb.policiesCount) },
            { label: 'Claims Pending', value: String(wb.claimsCount) },
            { label: 'High Priority Items', value: String(wb.highPriorityCount) }
          ]
        });
        actions.push({ label: 'Open My Workbasket', path: '/workbasket' });
      } else if (lower.includes('overdue') || lower.includes('due premium') || lower.includes('collection')) {
        intent = 'CORE_OVERDUE_PREMIUMS';
        const dues = await chatbotRepository.getOverdueOrDuePremiumsScoped(actor);
        groundedContext.duePremiums = dues;
        const overdueCnt = dues.filter((d) => d.DUE_STATUS === 'OVERDUE').length;
        fallbackReply = `There are **${dues.length}** upcoming/overdue premium installments in the top queue (**${overdueCnt}** overdue).`;
        if (dues.length > 0) {
          cards.push({
            title: 'Top Due / Overdue Premiums',
            items: dues.slice(0, 5).map((d) => ({
              label: `${d.POL_NO} — ${d.INSURED_NAME}`,
              value: `${fmtMoney(d.AMOUNT, ccy)} • ${d.DUE_DATE} (${d.DUE_STATUS})`
            }))
          });
        }
        actions.push({ label: 'Open Premium Collection', path: '/policy-administration/premium-collection' });
      } else if (lower.includes('product') || lower.includes('plan') || lower.includes('quote')) {
        intent = 'PRODUCTS_GUIDE';
        const products = await chatbotRepository.getActiveProductsSummary(8);
        groundedContext.products = products;
        fallbackReply = `Found **${products.length}** active life products configured in the system.`;
        cards.push({
          title: 'Active Products',
          items: products.map((p: any) => ({
            label: `${p.PROD_CODE} — ${p.PROD_NAME}`,
            value: `SA: ${fmtMoney(p.MIN_SA, ccy)} – ${fmtMoney(p.MAX_SA, ccy)}`
          }))
        });
        actions.push(
          { label: 'Open Quick Quote', path: '/individual-life/quick-quote' },
          { label: 'Product Setup', path: '/product-configuration/products' }
        );
      } else if (lower.includes('annuity')) {
        intent = 'CORE_NAV_ANNUITY';
        const stats = await chatbotRepository.getCoreOverviewStats();
        groundedContext.activeAnnuities = stats.activeAnnuities;
        fallbackReply = `There are currently **${stats.activeAnnuities}** active Annuity contracts (In Payout / Deferred). You can manage customers, proposals, 10-step payouts, survival verification, and valuation reports from the Annuity module.`;
        actions.push(
          { label: 'Annuity Lifecycle & Payouts', path: '/annuity/lifecycle' },
          { label: 'Annuity Valuation', path: '/annuity/valuation' }
        );
      } else if (lower.includes('number gen') || lower.includes('sequence')) {
        intent = 'CORE_NAV_NUMGEN';
        fallbackReply = `You can configure gap-free sequential numbering formats for Customer ID, Proposal Number, Policy Number, Surrender Number, and new custom modules under **Number Generation Setup**.`;
        actions.push({ label: 'Open Number Generation Setup', path: '/administration/number-generation' });
      } else if (lower.includes('customer') || lower.includes('kyc') || lower.includes('ocr')) {
        intent = 'CORE_NAV_CUSTOMERS';
        const stats = await chatbotRepository.getCoreOverviewStats();
        groundedContext.customers = { total: stats.totalCustomers, kycVerified: stats.kycVerifiedCustomers };
        fallbackReply = `There are **${stats.totalCustomers}** active customers (**${stats.kycVerifiedCustomers}** KYC verified). You can register customers with Image/PDF OCR auto-fill in Customer & KYC Management.`;
        actions.push({ label: 'Open Customers & KYC', path: '/administration/customers' });
      } else {
        intent = 'CORE_OVERVIEW';
        const stats = await chatbotRepository.getCoreOverviewStats();
        groundedContext.overview = stats;
        fallbackReply = `Hello **${actor.userName}** (${actor.userRole})! Here is the live Life Core snapshot: **${stats.inForcePolicies}** In-Force policies (out of ${stats.totalPolicies}), **${stats.pendingProposals}** pending proposals, **${stats.pendingApprovalPolicies}** policies awaiting approval, **${stats.openClaims}** open claims, and **${stats.activeAnnuities}** active annuity contracts. You can also ask me to look up any \`POL-...\`, \`PRP-...\`, or \`CUST...\` code!`;
        cards.push({
          title: 'Life Core Portfolio Snapshot',
          items: [
            { label: 'In-Force / Total Policies', value: `${stats.inForcePolicies} / ${stats.totalPolicies}` },
            { label: 'In-Force Sum Assured', value: fmtMoney(stats.totalSumAssured, ccy) },
            { label: 'Pending Proposals / Approvals', value: `${stats.pendingProposals} / ${stats.pendingApprovalPolicies}` },
            { label: 'Active Customers (KYC Verified)', value: `${stats.totalCustomers} (${stats.kycVerifiedCustomers})` },
            { label: 'Open Claims / Active Annuities', value: `${stats.openClaims} / ${stats.activeAnnuities}` }
          ]
        });
        actions.push(
          { label: 'My Workbasket', path: '/workbasket' },
          { label: 'Proposals', path: '/individual-life/proposal' },
          { label: 'Policies', path: '/policy-administration' }
        );
      }
    }

    // Optional Gemini Generative AI enrichment grounded on live DB data
    const aiOut = await callGeminiIfConfigured({
      actor,
      userMessage: message,
      groundedContext,
      fallbackReply,
      ccy
    });

    const aiMode: 'GEMINI_AI' | 'SMART_DB' = aiOut.usedGemini ? 'GEMINI_AI' : 'SMART_DB';
    const suggestions = getRoleQuickPrompts(actor.portalType, actor.userRole);

    const messageId = await chatbotRepository.saveMessage({
      sessionId,
      sender: 'ASSISTANT',
      messageText: aiOut.text,
      intentCode: intent,
      aiMode,
      metadata: { cards, actions, suggestions }
    });

    return {
      sessionId,
      messageId,
      reply: aiOut.text,
      intent,
      aiMode,
      cards,
      actions,
      suggestions
    };
  }
};
