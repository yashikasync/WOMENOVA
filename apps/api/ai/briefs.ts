import { dayLabel, money, singular } from '../../../packages/shared/model.ts';
import type { Bilingual, Order, Profile, State } from '../../../packages/shared/model.ts';
import { attention, digitalTwin, groupKpis, memberQuality } from '../insights.ts';
import { activePending, balanceDue, finalAccepted, plan, planPhase, price, quality, quoteOf, requireThat } from '../rules.ts';
import { earnings } from '../views.ts';

export const briefTopics = ['operations','order','quality','pricing','day'] as const;
export type BriefTopic = typeof briefTopics[number];
/** A brief calculated from records. Gemini may only rephrase and prioritise it. */
export type Brief = { headline: Bilingual; points: Bilingual[]; actions: Bilingual[]; data: unknown };
const line = (en: string, hi: string): Bilingual => ({ en: singular(en), hi: singular(hi) });
const percent = (value: number) => Math.round(value * 100) + '%';

export function buildBrief(s: State, actor: Profile, topic: BriefTopic, order?: Order): Brief {
  const group = s.groups.find(g => g.id === actor.groupId);
  const todo = attention(s, actor);
  if (topic === 'day') {
    requireThat(actor.role === 'member', 'Member access required.', 403);
    const mine = earnings(s, actor), pending = mine.reduce((n, r) => n + r.earned - r.paid, 0);
    const tasks = s.orders.filter(o => o.status === 'production').flatMap(o => o.tasks.filter(t => t.memberId === actor.id && t.done < t.units).map(t => ({ o, t })));
    return { headline: todo.length ? line('You have ' + todo.length + ' things to look at today.', 'आज आपको ' + todo.length + ' बातों पर ध्यान देना है।') : line('Nothing urgent today.', 'आज कोई ज़रूरी काम बाकी नहीं है।'),
      points: [...tasks.slice(0, 4).map(({ o, t }) => line(o.product.name + ': ' + (t.units - t.done) + ' of ' + t.units + ' units left, due ' + dayLabel(t.end) + '.', o.product.name + ': ' + t.units + ' में से ' + (t.units - t.done) + ' इकाइयाँ बाकी, तारीख ' + t.end + '।')),
        line('Verified work not paid yet: ' + money(pending) + '.', 'सत्यापित काम का बाकी भुगतान: ' + money(pending, 'hi') + '।')],
      actions: todo.slice(0, 4).map(a => a.text), data: { tasks: tasks.map(({ o, t }) => ({ product: o.product.name, units: t.units, done: t.done, due: t.end })), pending: money(pending), attention: todo.map(a => a.text.en) } };
  }
  if (topic === 'order' && actor.role === 'buyer') {
    requireThat(order, 'Order not found.', 404);
    const made = finalAccepted(order), due = balanceDue(order), next = todo.filter(a => a.orderId === order.id);
    return { headline: line(made + ' of ' + order.quantity + ' units have passed the quality check.', order.quantity + ' में से ' + made + ' इकाइयाँ जाँच में सही पाई गई हैं।'),
      points: [line('Promised date: ' + dayLabel(order.date) + '.', 'वादा की गई तारीख: ' + dayLabel(order.date, 'hi') + '।'),
        ...(quoteOf(order) ? [line('Still to pay: ' + money(due) + '.', 'बाकी भुगतान: ' + money(due, 'hi') + '।')] : [line('The group has not sent a quote yet.', 'समूह ने अभी कोटेशन नहीं भेजा है।')]),
        ...(activePending(order) ? [line('A refund is under review, so work and dispatch are paused.', 'रिफ़ंड की समीक्षा चल रही है, इसलिए काम और डिस्पैच रुके हैं।')] : [])],
      actions: next.map(a => a.text), data: { product: order.product.name, quantity: order.quantity, accepted: made, status: order.status, date: order.date, balance: money(due), next: next.map(a => a.text.en) } };
  }
  requireThat(actor.role === 'leader' && group, 'Leader access required.', 403);
  if (topic === 'operations') {
    const twin = digitalTwin(s, group), k = groupKpis(s, group, twin), short = twin.materials.filter(m => m.short), busiest = [...twin.members].sort((a, b) => b.openHours - a.openHours)[0];
    const urgent = todo.filter(a => a.level === 'urgent').length;
    return { headline: urgent ? line(urgent + (urgent === 1 ? ' urgent matter needs' : ' urgent matters need') + ' you today.', 'आज ' + urgent + ' ज़रूरी बातों पर आपका ध्यान चाहिए।') : line('Operations are on track. ' + k.openOrders + ' orders are open.', 'काम ठीक चल रहा है। ' + k.openOrders + ' ऑर्डर खुले हैं।'),
      points: [...(k.load === null ? [] : [line('The group is booked for ' + percent(k.load) + ' of its hours in the next 7 days.', 'अगले 7 दिनों में समूह के ' + percent(k.load) + ' घंटे भरे हैं।')]),
        ...(short.length ? [line('Low stock: ' + short.map(m => m.name).join(', ') + '.', 'कम स्टॉक: ' + short.map(m => m.name).join(', ') + '।')] : []),
        ...(busiest?.openHours ? [line(busiest.name + ' has the most open work, about ' + busiest.openHours + ' hours.', 'सबसे ज़्यादा काम ' + busiest.name + ' के पास है, लगभग ' + busiest.openHours + ' घंटे।')] : []),
        ...(k.balancesDue ? [line('Buyers still owe ' + money(k.balancesDue) + ' on funded orders.', 'चालू ऑर्डरों पर खरीदारों से ' + money(k.balancesDue, 'hi') + ' मिलना बाकी है।')] : [])],
      actions: todo.slice(0, 5).map(a => a.text),
      data: { openOrders: k.openOrders, balancesDue: money(k.balancesDue), bookedNext7Days: k.load === null ? null : percent(k.load), lowStock: short.map(m => ({ name: m.name, free: m.available, incoming: m.incoming })),
        workload: twin.members.map(m => ({ name: m.name, openHours: m.openHours })), attention: todo.map(a => ({ level: a.level, text: a.text.en })) } };
  }
  if (topic === 'quality') {
    const q = quality(s.orders.filter(o => o.groupId === group.id)), people = memberQuality(s, group).filter(m => m.topDefect);
    if (q.firstPass === null) return { headline: line('No inspections are recorded yet.', 'अभी कोई जाँच दर्ज नहीं है।'), points: [line('Insights appear after the first physical inspection.', 'पहली जाँच के बाद यहाँ जानकारी दिखेगी।')], actions: [], data: { inspectedUnits: 0 } };
    const [defect, units] = q.defects[0] ?? [];
    return { headline: line(percent(q.firstPass) + ' of ' + q.firstUnits + ' inspected units passed the first check.', q.firstUnits + ' जाँची गई इकाइयों में से ' + percent(q.firstPass) + ' पहली बार में सही रहीं।'),
      points: [...(defect ? [line('Most common defect: ' + defect + ' (' + units + ' units).', 'सबसे आम कमी: ' + defect + ' (' + units + ' इकाइयाँ)।')] : [line('No defects were recorded.', 'कोई कमी दर्ज नहीं हुई।')]),
        line(q.rework + ' units were sent for rework.', q.rework + ' इकाइयाँ सुधार के लिए भेजी गईं।')],
      actions: [...(defect ? [line('Show the team a correct sample for “' + defect + '” before the next batch.', 'अगले बैच से पहले टीम को “' + defect + '” का सही नमूना दिखाएं।')] : []),
        ...people.slice(0, 3).map(m => line('Offer ' + m.name + ' a short practice session on “' + m.topDefect + '”.', m.name + ' को “' + m.topDefect + '” पर छोटा अभ्यास दें।'))],
      data: { firstPass: percent(q.firstPass), inspected: q.firstUnits, rework: q.rework, defects: q.defects.slice(0, 5).map(([name, n]) => ({ name, units: n })), members: people.map(m => ({ name: m.name, defect: m.topDefect })) } };
  }
  requireThat(order, 'Order not found.', 404);
  if (topic === 'pricing') {
    const base = quoteOf(order)?.cost.base ?? order.product.price * order.quantity, c = price(s, order, base), low = base < c.minimum;
    return { headline: low ? line('This price is below the break-even price.', 'यह कीमत लागत से कम है।') : line('This price leaves an estimated surplus of ' + money(c.surplus) + '.', 'इस कीमत पर अनुमानित बचत ' + money(c.surplus, 'hi') + ' है।'),
      points: [line('Price ' + money(c.base) + ', total cost ' + money(c.totalCost) + ', break-even ' + money(c.minimum) + '.', 'कीमत ' + money(c.base, 'hi') + ', कुल लागत ' + money(c.totalCost, 'hi') + ', न्यूनतम कीमत ' + money(c.minimum, 'hi') + '।'),
        line('Largest costs: raw material ' + money(c.raw) + ' and direct work ' + money(c.direct) + '.', 'मुख्य लागत: कच्चा माल ' + money(c.raw, 'hi') + ' और सीधा काम ' + money(c.direct, 'hi') + '।'),
        c.partial ? line('A raw-material advance of ' + money(c.advance) + ' is possible.', 'कच्चे माल के लिए ' + money(c.advance, 'hi') + ' का अग्रिम संभव है।') : line('The group is short of ' + money(c.cashGap) + ' for an advance, so ask for full payment.', 'अग्रिम के लिए समूह के पास ' + money(c.cashGap, 'hi') + ' कम हैं, इसलिए पूरा भुगतान माँगें।')],
      actions: [line('Recommended price: ' + money(c.recommended) + '.', 'सुझाई गई कीमत: ' + money(c.recommended, 'hi') + '।')],
      data: { price: money(c.base), totalCost: money(c.totalCost), breakEven: money(c.minimum), recommended: money(c.recommended), raw: money(c.raw), direct: money(c.direct), support: money(c.support), surplus: money(c.surplus), advance: money(c.advance), advancePossible: c.partial, gap: money(c.cashGap) } };
  }
  const p = plan(s, order, planPhase(order)), own = todo.filter(a => a.orderId === order.id), late = p.date > order.date;
  return { headline: p.feasible ? line('The order fits its delivery date of ' + dayLabel(order.date) + '.', 'ऑर्डर तय तारीख ' + dayLabel(order.date, 'hi') + ' तक पूरा हो सकता है।')
      : p.unscheduled ? line(p.unscheduled + ' units have no available worker yet.', p.unscheduled + ' इकाइयों के लिए अभी कोई सदस्य उपलब्ध नहीं है।')
      : line('This order needs attention before ' + dayLabel(order.date) + '.', dayLabel(order.date, 'hi') + ' से पहले इस ऑर्डर पर ध्यान देना होगा।'),
    points: [...p.stages.map(x => line(x.name + ': ' + x.done + ' of ' + x.required + ' units done, ' + x.consented + ' agreed.', x.name + ': ' + x.required + ' में से ' + x.done + ' इकाइयाँ पूरी, ' + x.consented + ' पर सहमति।')),
      ...p.shortage.map(m => line(m.name + ': need ' + m.needed + ', have ' + m.available + ' ' + m.unit + '.', m.name + ': ज़रूरत ' + m.needed + ', उपलब्ध ' + m.available + ' ' + m.unit + '।'))].slice(0, 6),
    actions: [...own.map(a => a.text), ...(p.shortage.length ? [line('Order the missing raw material and record its expected date.', 'कम कच्चा माल मँगाएं और आने की तारीख दर्ज करें।')] : []),
      ...(late && !p.unscheduled ? [line('Compare options in the What-If simulator, then propose ' + dayLabel(p.date) + ' to the buyer.', 'विकल्पों की तुलना करें, फिर खरीदार को ' + dayLabel(p.date, 'hi') + ' का प्रस्ताव दें।')] : [])].slice(0, 5),
    data: { product: order.product.name, quantity: order.quantity, status: order.status, due: order.date, estimatedReady: p.date, unscheduled: p.unscheduled, bottlenecks: p.bottlenecks, shortage: p.shortage, stages: p.stages, attention: own.map(a => a.text.en) } };
}
