import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

type Found = Map<string, Set<string>>;
/** Attributes and calls whose text is never shown to a person. */
const hiddenAttributes = new Set(['className','name','value','type','variant','tone','to','href','src','id','key','autoComplete','role','rel','list','step','min','max','scope','path','aria-live','aria-controls',
  'aria-current','loading','decoding','accept','inputMode','fetchPriority','topic','defaultValue','method','lang','aria-labelledby','aria-describedby','target','state']);
const hiddenCalls = new Set(['say','api','upload','string','num','list','currency','useSay','localStorage.getItem','localStorage.setItem','perform','s.perform','document.createElement','window.addEventListener','window.removeEventListener']);
/** Position of the message in calls that show or record one. */
const messageArgument: Record<string, number> = { requireThat: 1, event: 3, record: 0, internal: 0, log: 2, tell: 2, complete: 0 };

const add = (found: Found, value: string, file: string) => {
  const label = value.replace(/\s+/g, ' ').trim();
  if (/[A-Za-z]{2}/.test(label)) found.set(label, (found.get(label) ?? new Set()).add(file));
};
function walk(file: string, visit: (node: ts.Node) => boolean | void) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const go = (node: ts.Node) => { if (visit(node) !== false) ts.forEachChild(node, go); };
  go(source);
}

/** English text shown by the web app: text between tags, visible attributes and sentences in code. */
export function interfaceText(): Found {
  const found: Found = new Map();
  for (const file of readdirSync('apps/web/src').filter(name => /\.tsx?$/.test(name) && !name.startsWith('hindi'))) walk('apps/web/src/' + file, node => {
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || ts.isTypeAliasDeclaration(node)) return false;
    if (ts.isJsxAttribute(node) && hiddenAttributes.has(node.name.getText())) {
      const tag = (node.parent.parent as ts.JsxOpeningLikeElement).tagName?.getText();
      if (!(node.name.getText() === 'name' && tag === 'PageTitle')) return false;
    }
    if (ts.isCallExpression(node) && hiddenCalls.has(node.expression.getText())) return false;
    if (ts.isJsxText(node)) add(found, node.text, file);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const parent = node.parent;
      if (ts.isPropertyAssignment(parent) && parent.name === node) return;
      if (ts.isBinaryExpression(parent) && ['===','!=='].includes(parent.operatorToken.getText())) return;
      const sentence = /^([A-Z][A-Za-z’'“(]|[AI] [a-z]|[0-9]+%? [a-z])/.test(node.text) && !/^[A-Z_]+$/.test(node.text) && !/^(Content-Type|GET|POST|Enter|Asia\/Kolkata|SpeechRecognition)$/.test(node.text);
      const label = (at: ts.Node): boolean => ts.isCallExpression(at) ? at.expression.getText() === 't' : ts.isConditionalExpression(at) && label(at.parent);
      const word = label(parent) && !(ts.isConditionalExpression(parent) && parent.condition === node);
      if (sentence || word) add(found, node.text, file);
    }
  });
  return found;
}

/** Errors, notifications and history entries written by the server. Messages joined from parts are listed separately. */
export function serverText(): { fixed: Found; joined: Found } {
  const fixed: Found = new Map(), joined: Found = new Map();
  for (const file of ['main.ts','accounts.ts','email.ts','workflow.ts','payments.ts','rules.ts','razorpay.ts','views.ts','insights.ts','ai/briefs.ts']) {
    const collect = (node: ts.Node | undefined): void => {
      if (!node) return;
      if (ts.isStringLiteral(node)) add(fixed, node.text, file);
      else if (ts.isConditionalExpression(node)) { collect(node.whenTrue); collect(node.whenFalse); }
      else if (ts.isBinaryExpression(node) && node.operatorToken.getText() === '||') { collect(node.left); collect(node.right); }
      else if (ts.isBinaryExpression(node) && node.operatorToken.getText() === '+') add(joined, node.getText(), file);
    };
    walk('apps/api/' + file, node => {
      if (ts.isCallExpression(node) && node.expression.getText() in messageArgument) collect(node.arguments[messageArgument[node.expression.getText()]]);
      if (ts.isNewExpression(node) && node.expression.getText() === 'Problem') collect(node.arguments?.[1]);
      if (ts.isPropertyAssignment(node) && ['error','reason','availability','note'].includes(node.name.getText())) collect(node.initializer);
    });
  }
  return { fixed, joined };
}
