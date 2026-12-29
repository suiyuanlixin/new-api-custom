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
import { Check, Copy } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { handleServerError } from '@/lib/handle-server-error'
import { cn } from '@/lib/utils'

type CopyButtonProps = Omit<
  ComponentProps<typeof Button>,
  'value' | 'type' | 'render' | 'nativeButton' | 'variant'
> & {
  value: string | (() => Promise<string>)
  iconClassName?: string
  variant?: 'ghost' | 'outline' | 'default' | 'secondary' | 'destructive'
  tooltip?: string
  successTooltip?: string
}

export function CopyButton({
  value,
  children,
  className,
  iconClassName,
  variant = 'ghost',
  size = 'icon',
  tooltip,
  successTooltip,
  'aria-label': ariaLabel,
  onClick,
  ...props
}: CopyButtonProps) {
  const { t } = useTranslation()
  const {
    copiedText,
    isCopied: didCopy,
    copyToClipboard,
  } = useCopyToClipboard({ notify: false })
  const isCopied = typeof value === 'string' ? copiedText === value : didCopy
  const resolvedTooltip = tooltip ?? t('Copy to clipboard')
  const resolvedSuccessTooltip = successTooltip ?? t('Copied!')
  const resolvedAriaLabel = ariaLabel ?? resolvedTooltip
  const copiedAriaLabel = t('Copied')

  const button = (
    <Button
      {...props}
      type='button'
      variant={variant}
      size={size}
      className={cn('shrink-0', className)}
      onClick={async (event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        try {
          if (
            !(await copyToClipboard(
              typeof value === 'string' ? value : value()
            ))
          ) {
            toast.error(t('Failed to copy to clipboard'))
          }
        } catch (error) {
          handleServerError(error, t('Failed to copy to clipboard'))
        }
      }}
      data-copy-state={isCopied ? 'copied' : 'ready'}
      aria-label={isCopied ? copiedAriaLabel : resolvedAriaLabel}
    >
      {isCopied ? (
        <Check
          aria-hidden='true'
          className={cn('text-success', iconClassName)}
        />
      ) : (
        <Copy aria-hidden='true' className={iconClassName} />
      )}
      {children}
    </Button>
  )

  if (tooltip || successTooltip) {
    return (
      <Tooltip>
        <TooltipTrigger render={button} />
        <TooltipContent>
          <p>{isCopied ? resolvedSuccessTooltip : resolvedTooltip}</p>
        </TooltipContent>
      </Tooltip>
    )
  }

  return button
}
