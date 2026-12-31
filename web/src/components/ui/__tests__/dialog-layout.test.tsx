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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'

import { Dialog as DialogRoot, DialogContent, DialogTitle } from '../dialog'
import { Sheet, SheetContent, SheetTitle } from '../sheet'

describe('dialog viewport layout', () => {
  test('opens a large task as a full page with a return action and no scrim', async () => {
    const close = vi.fn()
    render(
      <Dialog page open onOpenChange={close} title='Edit plan'>
        <p>Plan settings</p>
      </Dialog>
    )
    const page = screen.getByRole('dialog', { name: 'Edit plan' })
    expect(page).toHaveAttribute('data-workspace-page')
    expect(page.querySelector('[data-slot=workspace-art]')).toBeNull()
    expect(document.querySelector('[data-slot=dialog-overlay]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(close).toHaveBeenCalledWith(false, expect.anything())
  })

  test('a pending full-page confirmation disables both ways out', async () => {
    const close = vi.fn()
    render(
      <ConfirmDialog
        open
        page
        isLoading
        title='Review updates'
        desc='Saving'
        onOpenChange={close}
        handleConfirm={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(close).not.toHaveBeenCalled()
  })

  test('long content shrinks independently of a stacked action footer', async () => {
    const onConfirm = vi.fn()
    render(
      <Dialog
        open
        title='System updates'
        contentHeight='720px'
        footer={
          <>
            <Button onClick={onConfirm}>Check again</Button>
            <Button>Ignore this version</Button>
            <Button>Go to GitHub</Button>
          </>
        }
      >
        <p>Long release notes</p>
      </Dialog>
    )
    const dialog = screen.getByRole('dialog', { name: 'System updates' })
    // Keep a dynamic-viewport fallback when global CSS variables are missing.
    expect(dialog).toHaveClass(
      'max-h-[var(--dialog-available-height,calc(100dvh-2rem))]'
    )
    expect(dialog).toHaveClass('top-[var(--dialog-viewport-center,50dvh)]')
    expect(dialog.querySelector('[data-slot=dialog-header]')).toHaveClass(
      'pe-10'
    )
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('end-2')
    expect(dialog).toHaveClass(
      'overlay-dialog',
      '-translate-x-1/2',
      '-translate-y-1/2'
    )
    expect(document.querySelector('[data-slot=dialog-overlay]')).toHaveClass(
      'overlay-backdrop'
    )
    // If header and footer alone exceed a short viewport, the popup itself
    // must remain scrollable instead of clipping its actions.
    expect(dialog).toHaveClass('overflow-y-auto', 'overscroll-contain')
    const body =
      screen.getByText('Long release notes').parentElement?.parentElement
    expect(body).toHaveClass('min-h-0', 'overflow-y-auto')
    expect(body).not.toHaveClass('max-h-[calc(100vh-14rem)]')
    const footer = dialog.querySelector('[data-slot=dialog-footer]')
    expect(footer).toHaveClass('flex-shrink-0')
    expect(body?.contains(footer)).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  test('unwrapped dialogs bound and scroll long content within the visible viewport', () => {
    render(
      <DialogRoot open>
        <DialogContent>
          <DialogTitle>Long dialog</DialogTitle>
          <p>Long content</p>
        </DialogContent>
      </DialogRoot>
    )
    expect(screen.getByRole('dialog', { name: 'Long dialog' })).toHaveClass(
      'top-[var(--dialog-viewport-center,50dvh)]',
      'max-h-[var(--dialog-available-height,calc(100dvh-2rem))]',
      'overflow-y-auto',
      'overscroll-contain'
    )
  })

  test.each(['left', 'right', 'top', 'bottom'] as const)(
    'uses the %s edge for sheet motion without changing Escape dismissal',
    async (side) => {
      const user = userEvent.setup()
      render(
        <Sheet defaultOpen>
          <SheetContent side={side}>
            <SheetTitle>Adjust filters</SheetTitle>
          </SheetContent>
        </Sheet>
      )
      const panel = screen.getByRole('dialog', { name: 'Adjust filters' })
      expect(panel).toHaveAttribute('data-side', side)
      expect(panel).toHaveClass('overlay-sheet')
      expect(document.querySelector('[data-slot=sheet-overlay]')).toHaveClass(
        'overlay-backdrop'
      )
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
  )

  test('confirmation dialogs scroll overflowing content and keep confirmation usable', async () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title='Confirm changes'
        desc='A long confirmation description'
        handleConfirm={onConfirm}
      />
    )
    expect(
      screen.getByRole('alertdialog', { name: 'Confirm changes' })
    ).toHaveClass(
      'overlay-dialog',
      '-translate-x-1/2',
      '-translate-y-1/2',
      'top-[var(--dialog-viewport-center,50dvh)]',
      'max-h-[var(--dialog-available-height,calc(100dvh-2rem))]',
      'overflow-y-auto',
      'overscroll-contain'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})
