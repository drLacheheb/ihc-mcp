import type { Rule } from 'eslint'

// A describe callback registers a suite. Count its individual tests and
// helpers, and let max-lines bound the suite as a whole.
export const testLength: Rule.RuleModule = {
  meta: { type: 'suggestion', schema: [] },
  create(context) {
    const source = context.sourceCode
    function check(node: Rule.Node) {
      const call = node.parent
      const callee =
        call?.type === 'CallExpression' && call.arguments.some((arg) => arg === node)
          ? source.getText(call.callee)
          : ''
      if (/^(?:test\.)?describe(?:\.|$)/.test(callee)) {
        return
      }
      const limit = /^(?:it|test)(?:\.each\(|$)/.test(callee) ? 60 : 40
      const lines = new Set<number>()
      for (const token of source.getTokens(node)) {
        for (let line = token.loc.start.line; line <= token.loc.end.line; line++) {
          if (source.lines[line - 1]?.trim()) {
            lines.add(line)
          }
        }
      }
      if (lines.size > limit) {
        context.report({
          node,
          message: `Split this ${String(lines.size)}-line ${limit === 60 ? 'test' : 'helper'} (maximum ${String(limit)}).`
        })
      }
    }
    return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check }
  }
}
