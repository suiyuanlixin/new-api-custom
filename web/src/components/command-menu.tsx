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
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, Laptop, Moon, Sun } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { useSearch } from '@/context/search-provider'
import { useTheme } from '@/context/theme-provider'
import { useSidebarView } from '@/hooks/use-sidebar-view'

export function CommandMenu() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { open, setOpen, triggerRef, navigationTriggerRef } = useSearch()
  // Preserve the sidebar's role and module filtering in search results.
  const { navGroups } = useSidebarView()

  const runCommand = useCallback(
    (command: () => unknown) => {
      setOpen(false)
      void command()
    },
    [setOpen]
  )

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      finalFocus={() => triggerRef.current ?? navigationTriggerRef.current}
      title={t('Search console')}
      description={t('Search pages and settings available to your account.')}
      contentClassName='px-4 sm:max-w-xl sm:px-5'
      headerClassName='px-1'
      bodyClassName='p-0'
    >
      <Command label={t('Search console')} layout='search-dialog'>
        <CommandInput
          autoFocus
          placeholder={t('Search console')}
          aria-label={t('Search console')}
        />
        <CommandList className='max-h-[min(55svh,26rem)]'>
          <CommandEmpty>{t('No results found.')}</CommandEmpty>
          {navGroups.map((group) => (
            <CommandGroup key={group.id || group.title} heading={group.title}>
              {group.items.map((navItem) => {
                const Icon = navItem.icon ?? ArrowRight
                if (navItem.url) {
                  return (
                    <CommandItem
                      key={navItem.url}
                      value={navItem.title}
                      keywords={[navItem.url, group.title]}
                      className='items-start gap-3 py-3'
                      onSelect={() =>
                        runCommand(() => navigate({ to: navItem.url }))
                      }
                    >
                      <Icon
                        className='text-muted-foreground mt-0.5 size-4 shrink-0'
                        aria-hidden='true'
                      />
                      <span className='min-w-0 font-medium wrap-anywhere'>
                        {navItem.title}
                      </span>
                    </CommandItem>
                  )
                }

                return navItem.items?.map((subItem) => (
                  <CommandItem
                    key={subItem.url}
                    value={`${navItem.title} ${subItem.title}`}
                    keywords={[subItem.url ?? '', group.title]}
                    className='items-start gap-3 py-3'
                    onSelect={() =>
                      runCommand(() => navigate({ to: subItem.url }))
                    }
                  >
                    <Icon
                      className='text-muted-foreground mt-0.5 size-4 shrink-0'
                      aria-hidden='true'
                    />
                    <span className='min-w-0'>
                      <span className='text-muted-foreground mb-1 block text-xs'>
                        {navItem.title}
                      </span>
                      <span className='block font-medium wrap-anywhere'>
                        {subItem.title}
                      </span>
                    </span>
                  </CommandItem>
                ))
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading={t('Theme')}>
            <CommandItem onSelect={() => runCommand(() => setTheme('light'))}>
              <Sun /> <span>{t('Light')}</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('dark'))}>
              <Moon /> <span>{t('Dark')}</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('system'))}>
              <Laptop /> <span>{t('System')}</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </Dialog>
  )
}
