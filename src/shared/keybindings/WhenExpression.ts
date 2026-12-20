/**
 * A parsed `when` clause, as used by VS Code keybindings:
 *
 *   editorHasSelection
 *   !editorReadonly && editorLangId == markdown
 *   (inTable || inList) && !suggestWidgetVisible
 *
 * Supported: identifiers, `!`, `&&`, `||`, parentheses, `==` and `!=` against a
 * word, number or quoted string. `&&` binds tighter than `||`. This is a subset of
 * VS Code's grammar; it can grow (`=~`, `in`, `<`...) without changing callers.
 */

export type ContextLookup = (key: string) => unknown

interface Node {
  evaluate(context: ContextLookup): boolean
}

class KeyNode implements Node {
  constructor(private readonly key: string) {}
  evaluate(context: ContextLookup): boolean {
    return Boolean(context(this.key))
  }
}

class EqualsNode implements Node {
  constructor(
    private readonly key: string,
    private readonly value: string,
    private readonly negate: boolean
  ) {}
  evaluate(context: ContextLookup): boolean {
    // Compare as strings so `tabSize == 2` matches both 2 and "2", as VS Code does.
    const equal = String(context(this.key)) === this.value
    return this.negate ? !equal : equal
  }
}

class NotNode implements Node {
  constructor(private readonly operand: Node) {}
  evaluate(context: ContextLookup): boolean {
    return !this.operand.evaluate(context)
  }
}

class BinaryNode implements Node {
  constructor(
    private readonly operator: '&&' | '||',
    private readonly left: Node,
    private readonly right: Node
  ) {}
  evaluate(context: ContextLookup): boolean {
    return this.operator === '&&'
      ? this.left.evaluate(context) && this.right.evaluate(context)
      : this.left.evaluate(context) || this.right.evaluate(context)
  }
}

const TOKEN_PATTERN = /\s*(&&|\|\||==|!=|!|\(|\)|'[^']*'|"[^"]*"|[\w.\-:]+)/y

export class WhenExpression {
  private constructor(
    readonly source: string,
    private readonly root: Node
  ) {}

  static parse(source: string): WhenExpression {
    return new WhenExpression(source, new Parser(source).parse())
  }

  evaluate(context: ContextLookup): boolean {
    return this.root.evaluate(context)
  }
}

/** Recursive-descent parser: or := and ('||' and)* ; and := unary ('&&' unary)* */
class Parser {
  private readonly tokens: string[] = []
  private position = 0

  constructor(private readonly source: string) {
    // A sticky regex resets lastIndex to 0 when it stops matching, so track the end.
    let end = 0
    TOKEN_PATTERN.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TOKEN_PATTERN.exec(source))) {
      this.tokens.push(match[1])
      end = TOKEN_PATTERN.lastIndex
    }
    const rest = source.slice(end).trim()
    if (rest) throw this.error(`unexpected "${rest}"`)
  }

  parse(): Node {
    const node = this.parseOr()
    if (this.position < this.tokens.length) throw this.error(`unexpected "${this.peek()}"`)
    return node
  }

  private parseOr(): Node {
    let node = this.parseAnd()
    while (this.peek() === '||') {
      this.position++
      node = new BinaryNode('||', node, this.parseAnd())
    }
    return node
  }

  private parseAnd(): Node {
    let node = this.parseUnary()
    while (this.peek() === '&&') {
      this.position++
      node = new BinaryNode('&&', node, this.parseUnary())
    }
    return node
  }

  private parseUnary(): Node {
    if (this.peek() === '!') {
      this.position++
      return new NotNode(this.parseUnary())
    }
    return this.parsePrimary()
  }

  private parsePrimary(): Node {
    const token = this.next()
    if (token === '(') {
      const node = this.parseOr()
      if (this.next() !== ')') throw this.error('missing ")"')
      return node
    }
    if (!token || !/^[\w.\-:]+$/.test(token)) throw this.error(`unexpected "${token ?? 'end'}"`)

    const operator = this.peek()
    if (operator === '==' || operator === '!=') {
      this.position++
      const value = this.next()
      if (!value) throw this.error('missing value after ' + operator)
      return new EqualsNode(token, value.replace(/^(['"])(.*)\1$/, '$2'), operator === '!=')
    }
    return new KeyNode(token)
  }

  private peek(): string | undefined {
    return this.tokens[this.position]
  }

  private next(): string | undefined {
    return this.tokens[this.position++]
  }

  private error(message: string): Error {
    return new Error(`Invalid when clause "${this.source}": ${message}`)
  }
}
