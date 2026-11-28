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
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { DEFAULT_LOGO } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'
import { NavLinkItem } from './nav-link-item'

const AUTH_PROMPT_SECONDS = 5
const mastheadDividerClass = 'bg-rule h-4 data-vertical:self-center'

type AuthPromptTarget = {
  title: string
  href: string
}

export interface PublicHeaderProps {
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  activeSectionHref?: string
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
  containerClassName?: string
  scrollContainerRef?: React.RefObject<HTMLElement | null>
}

export function PublicHeader(props: PublicHeaderProps) {
  const {
    navLinks = defaultTopNavLinks,
    showThemeSwitch = true,
    showLanguageSwitcher = true,
    logo: customLogo,
    siteName: customSiteName,
    homeUrl = '/',
    showAuthButtons = true,
    showNotifications = true,
  } = props

  const { t } = useTranslation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileMenuId = useId()
  const mobileToggle = useRef<HTMLButtonElement>(null)
  const [authPromptTarget, setAuthPromptTarget] =
    useState<AuthPromptTarget | null>(null)
  const [authPromptSecondsLeft, setAuthPromptSecondsLeft] =
    useState(AUTH_PROMPT_SECONDS)
  const { auth } = useAuthStore()
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const dynamicLinks = useTopNavLinks()
  const notifications = useNotifications()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const isNarrow = useMediaQuery('(width < 24rem)')
  const preferencesInMenu =
    isNarrow && (showLanguageSwitcher || showThemeSwitch)

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const configuredLinks =
    dynamicLinks.length > 0
      ? dynamicLinks
      : navLinks.map((link) => ({ ...link, title: t(link.title) }))
  const links = props.showNavigation === false ? [] : configuredLinks
  const actionHref = isAuthenticated ? '/dashboard' : '/sign-in'
  const configuredAction = links.find(
    (link) => !link.external && link.href === actionHref
  )
  const mobileAction =
    showAuthButtons && (!isAuthenticated || !configuredAction)
      ? {
          ...configuredAction,
          href: actionHref,
          title: isAuthenticated ? t('Go to Dashboard') : t('Sign in'),
        }
      : null
  const mobileLinks = mobileAction
    ? links.filter((link) => link.external || link.href !== mobileAction.href)
    : links
  const hasMobileMenu =
    mobileLinks.length > 0 || !!mobileAction || preferencesInMenu
  const preferences = (
    <>
      {showLanguageSwitcher && <LanguageSwitcher compact />}
      {showThemeSwitch && <ThemeSwitch />}
    </>
  )

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      alt=''
      loading={loading}
      logoLoaded={logoLoaded}
      className={
        systemLogo === DEFAULT_LOGO ? '-translate-y-[0.5px]' : undefined
      }
    />
  )
  if (customLogo) {
    logoContent = (
      <span className='h-masthead-icon flex max-w-[4em] shrink-0 items-center [&>*]:h-full [&>*]:max-w-full'>
        {customLogo}
      </span>
    )
  }
  if (loading) {
    logoContent = <Skeleton className='h-masthead-icon aspect-[2.26]' />
  }

  let authContent = (
    <Button
      size='sm'
      className='ms-2 h-8 px-3.5 text-xs font-medium'
      render={<Link to='/sign-in' />}
    >
      {t('Sign in')}
    </Button>
  )
  if (isAuthenticated) authContent = <ProfileDropdown />
  if (loading) {
    authContent = <Skeleton className='rounded-control ms-2 h-8 w-20' />
  }

  useEffect(() => {
    const container = props.scrollContainerRef?.current
    const scrolledViewports = new Set<HTMLElement>()
    if (container) {
      for (const element of [
        container,
        ...container.querySelectorAll<HTMLElement>('*'),
      ]) {
        if (element.scrollTop > 0) scrolledViewports.add(element)
      }
    }
    // A custom scroll root stays covered until all of its vertically scrolled
    // viewports return to the top; a horizontal scroll must not clear it.
    const onScroll = (event?: Event) => {
      if (!container) {
        setScrolled(window.scrollY > 0)
        return
      }
      if (event?.target instanceof HTMLElement) {
        const viewport = event.target
        if (viewport.scrollTop > 0) scrolledViewports.add(viewport)
        else scrolledViewports.delete(viewport)
      }
      for (const viewport of scrolledViewports) {
        if (!container.contains(viewport) || viewport.scrollTop <= 0) {
          scrolledViewports.delete(viewport)
        }
      }
      setScrolled(scrolledViewports.size > 0)
    }
    onScroll()
    const target = container ?? window
    target.addEventListener('scroll', onScroll, {
      passive: true,
      capture: !!container,
    })
    // Route transitions can replace a scrolled viewport without a scroll event.
    const observer = container ? new MutationObserver(() => onScroll()) : null
    if (container) {
      observer?.observe(container, { childList: true, subtree: true })
    }
    return () => {
      target.removeEventListener('scroll', onScroll, !!container)
      observer?.disconnect()
    }
  }, [props.scrollContainerRef])

  useEffect(() => {
    if (!mobileOpen) return
    if (isDesktop || !hasMobileMenu) {
      setMobileOpen(false)
      return
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setMobileOpen(false)
      mobileToggle.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [hasMobileMenu, isDesktop, mobileOpen])

  useEffect(() => {
    if (!authPromptTarget) return

    const intervalId = window.setInterval(() => {
      setAuthPromptSecondsLeft((seconds) => Math.max(seconds - 1, 0))
    }, 1000)

    const timeoutId = window.setTimeout(() => {
      const redirect = authPromptTarget.href
      setAuthPromptTarget(null)
      navigate({ to: '/sign-in', search: { redirect } })
    }, AUTH_PROMPT_SECONDS * 1000)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [authPromptTarget, navigate])

  const closeAuthPrompt = useCallback(() => {
    setAuthPromptTarget(null)
    setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
  }, [])

  const navigateToSignIn = useCallback(() => {
    const redirect = authPromptTarget?.href || '/'
    setAuthPromptTarget(null)
    navigate({ to: '/sign-in', search: { redirect } })
  }, [authPromptTarget?.href, navigate])

  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      link: TopNavLink,
      closeMobile = false
    ) => {
      if (link.disabled) {
        event.preventDefault()
        return
      }

      if (link.requiresAuth) {
        event.preventDefault()
        if (closeMobile) {
          setMobileOpen(false)
        }
        setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
        setAuthPromptTarget({
          title: link.title,
          href: link.href,
        })
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
      }
    },
    []
  )

  return (
    <>
      <Collapsible
        render={<header />}
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        onBlur={(event) => {
          const next = event.relatedTarget
          if (!mobileOpen || !next || event.currentTarget.contains(next)) return
          // A preference menu renders in a portal, outside the header element.
          const menu = next.closest('[role=menu]')
          const trigger = event.currentTarget.querySelector(
            '[aria-haspopup=menu][aria-expanded=true]'
          )
          if (menu && trigger?.getAttribute('aria-controls') === menu.id) return
          setMobileOpen(false)
        }}
        className={cn(
          'fixed inset-x-0 top-0 z-50 h-16 border-b motion-safe:transition-colors motion-safe:ease-out',
          scrolled || mobileOpen
            ? 'border-rule bg-paper'
            : 'border-transparent bg-transparent',
          props.className
        )}
      >
        <div
          className={cn(
            'mx-auto h-full max-w-7xl px-4 max-[24rem]:px-3 md:px-6',
            props.containerClassName
          )}
        >
          <nav
            className='flex h-full min-w-0 items-center gap-1 max-[24rem]:gap-0 lg:gap-5'
            onFocus={(event) => {
              if (mobileOpen && event.target !== mobileToggle.current) {
                setMobileOpen(false)
              }
            }}
          >
            {props.leftContent}
            {/* Logo */}
            <Link
              to={homeUrl}
              aria-label={displaySiteName}
              className='font-display focus-visible:outline-ring flex min-h-9 min-w-0 items-center gap-2 overflow-hidden text-[1.25rem] leading-none font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 max-lg:flex-1 lg:flex-none lg:gap-3'
            >
              {logoContent}
              <span
                className='max-w-48 min-w-0 truncate'
                title={displaySiteName}
              >
                {loading ? <Skeleton className='h-4 w-16' /> : displaySiteName}
              </span>
            </Link>

            {/* Desktop nav */}
            {links.length > 0 && (
              <div
                role='group'
                aria-label={t('Header navigation')}
                className='hidden min-w-0 items-center gap-x-4 lg:flex'
              >
                <Separator
                  orientation='vertical'
                  aria-hidden='true'
                  className={mastheadDividerClass}
                />
                {links.map((link) => (
                  <NavLinkItem
                    key={`${link.title}:${link.href}`}
                    link={link}
                    currentSection={link.href === props.activeSectionHref}
                    onClick={(event) => handleNavLinkClick(event, link)}
                    className='focus-visible:outline-ring aria-[current]:text-foreground min-w-0 truncate py-2 text-sm font-medium decoration-1 underline-offset-[6px] hover:underline focus-visible:outline-2 aria-[current]:underline aria-[current]:decoration-2'
                  />
                ))}
              </div>
            )}

            <div
              data-slot='masthead-actions'
              className='ms-auto flex shrink-0 items-center gap-0.5 max-[24rem]:gap-0 lg:gap-1'
            >
              {!preferencesInMenu && preferences}
              {showNotifications && (
                <NotificationPopover
                  open={notifications.popoverOpen}
                  onOpenChange={notifications.setPopoverOpen}
                  unreadCount={notifications.unreadCount}
                  activeTab={notifications.activeTab}
                  onTabChange={notifications.setActiveTab}
                  notice={notifications.notice}
                  announcements={notifications.announcements}
                  loading={notifications.loading}
                />
              )}
              {isDesktop &&
                showAuthButtons &&
                (showLanguageSwitcher ||
                  showThemeSwitch ||
                  showNotifications) && (
                  <Separator
                    orientation='vertical'
                    aria-hidden='true'
                    className={cn(mastheadDividerClass, 'mx-2')}
                  />
                )}
              {showAuthButtons &&
                (isDesktop || (!loading && isAuthenticated)) &&
                authContent}
              {hasMobileMenu && (
                <CollapsibleTrigger
                  render={
                    <Button variant='ghost' size='icon' className='lg:hidden' />
                  }
                  ref={mobileToggle}
                  aria-controls={mobileMenuId}
                  aria-label={t('Toggle navigation menu')}
                >
                  <span
                    aria-hidden='true'
                    className='masthead-menu-icon size-5'
                  >
                    <span />
                    <span />
                    <span />
                  </span>
                </CollapsibleTrigger>
              )}
            </div>
          </nav>
        </div>
        <CollapsibleContent
          id={mobileMenuId}
          keepMounted
          inert={!mobileOpen}
          className='masthead-menu bg-paper fixed inset-x-0 top-16 h-[calc(100dvh---spacing(16))] overflow-y-auto overscroll-contain lg:hidden'
        >
          <nav
            aria-label={t('Header navigation')}
            className='mx-auto flex min-h-full max-w-7xl flex-col gap-6 px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8'
          >
            {mobileLinks.length > 0 && (
              <ul className='border-rule divide-rule divide-y border-b'>
                {mobileLinks.map((link, index) => (
                  <li
                    key={`${link.title}:${link.href}`}
                    className='masthead-menu-item'
                    style={
                      {
                        '--menu-delay': `${100 + index * 50}ms`,
                      } as CSSProperties
                    }
                  >
                    <NavLinkItem
                      link={link}
                      currentSection={link.href === props.activeSectionHref}
                      onClick={(event) => handleNavLinkClick(event, link, true)}
                      className='focus-visible:outline-ring aria-[current]:text-foreground flex min-h-12 items-center justify-between gap-4 py-3 text-base leading-snug wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current]:font-semibold aria-[current]:underline'
                    >
                      {link.title}
                      {link.external && (
                        <ArrowUpRight
                          aria-hidden='true'
                          className='size-4 shrink-0'
                        />
                      )}
                    </NavLinkItem>
                  </li>
                ))}
              </ul>
            )}
            {preferencesInMenu && (
              <div className='border-rule mt-auto flex items-center justify-end gap-1 border-t pt-3'>
                {preferences}
              </div>
            )}
            {mobileAction && (
              <div
                className={cn(
                  'masthead-menu-item',
                  !preferencesInMenu && 'mt-auto'
                )}
              >
                <NavLinkItem
                  link={mobileAction}
                  currentSection={mobileAction.href === props.activeSectionHref}
                  onClick={(event) =>
                    handleNavLinkClick(event, mobileAction, true)
                  }
                  className={buttonVariants({
                    className:
                      'hover:text-primary-foreground h-auto min-h-11 w-full py-2 text-center whitespace-normal',
                  })}
                />
              </div>
            )}
          </nav>
        </CollapsibleContent>
      </Collapsible>

      <Dialog
        open={!!authPromptTarget}
        onOpenChange={(open) => {
          if (!open) {
            closeAuthPrompt()
          }
        }}
        title={t('Sign in required')}
        description={t('Please sign in to view {{module}}.', {
          module: authPromptTarget?.title || '',
        })}
        contentClassName='sm:max-w-md'
        contentHeight='auto'
        footer={
          <>
            <Button variant='outline' onClick={closeAuthPrompt}>
              {t('Cancel')}
            </Button>
            <Button onClick={navigateToSignIn}>{t('Sign in now')}</Button>
          </>
        }
      >
        <div className='bg-muted/40 text-muted-foreground rounded-control px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
