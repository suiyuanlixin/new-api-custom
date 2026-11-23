/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
const owners = new Set([
  'Button',
  'Badge',
  'StatusBadge',
  'GroupBadge',
  'GroupMultiplierBadge',
  'Avatar',
  'AvatarImage',
  'AvatarFallback',
  'Card',
  'StaticDataTable',
  'Input',
  'Textarea',
  'SelectTrigger',
  'SelectContent',
  'DropdownMenuContent',
  'DialogContent',
  'PopoverContent',
  'TooltipContent',
  'TabsList',
  'TabsTrigger',
])

// Direct utilities, including responsive modifiers; a descendant or a pseudo
// element can have a different job (e.g. a small status dot inside a button).
const corner =
  /(?:^|\s)(?:(?!before:|after:)[\w/-]+(?:\[[^\]\s]+\][\w/-]*)?:)*!?rounded(?:-[^\s:!]+)?!?(?=\s|$)/

function hasCorner(node, keys, defaultUtility) {
  if (!node) return false
  if (node.type === 'Literal' || node.type === 'TemplateElement') {
    const value = node.type === 'Literal' ? node.value : node.value.raw
    return (
      typeof value === 'string' &&
      value
        .split(/\s+/)
        .some((token) => token !== defaultUtility && corner.test(token))
    )
  }
  return (keys[node.type] ?? []).some((key) => {
    const child = node[key]
    return Array.isArray(child)
      ? child.some((part) => hasCorner(part, keys, defaultUtility))
      : hasCorner(child, keys, defaultUtility)
  })
}

export default {
  rules: {
    'component-shape': {
      meta: {
        type: 'problem',
        schema: [],
        messages: {
          override:
            'Use the shared component shape. For Button, select the semantic shape prop instead of adding a rounded utility.',
        },
      },
      create(context) {
        const components = new Map()
        return {
          ImportDeclaration(node) {
            if (!/^(?:@\/components\/|\.)/.test(node.source.value)) return
            for (const spec of node.specifiers) {
              if (owners.has(spec.imported?.name)) {
                components.set(spec.local.name, spec.imported.name)
              }
            }
          },
          JSXOpeningElement(node) {
            const component = components.get(node.name.name)
            if (!component) return
            let defaultUtility
            if (component === 'Badge') defaultUtility = 'rounded-full'
            if (
              component === 'Button' &&
              !node.attributes.some((item) => item.name?.name === 'shape')
            ) {
              defaultUtility = 'rounded'
            }
            const attr = node.attributes.find(
              (item) => item.name?.name === 'className'
            )
            if (
              attr &&
              hasCorner(
                attr.value,
                context.sourceCode.visitorKeys,
                defaultUtility
              )
            ) {
              context.report({ node: attr, messageId: 'override' })
            }
            const style = node.attributes.find(
              (item) => item.name?.name === 'style'
            )
            for (const prop of style?.value?.expression?.properties ?? []) {
              if (
                /^border(?:TopLeft|TopRight|BottomLeft|BottomRight|StartStart|StartEnd|EndStart|EndEnd)?Radius$/.test(
                  prop.key?.name ?? prop.key?.value
                )
              ) {
                context.report({ node: prop, messageId: 'override' })
              }
            }
          },
        }
      },
    },
  },
}
