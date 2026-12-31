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
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StickToBottomContext } from 'use-stick-to-bottom'

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from '@/components/ai-elements/conversation'
import { Loader } from '@/components/ai-elements/loader'
import { Message } from '@/components/ai-elements/message'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'

import {
  getChatMessageRenderState,
  getEditingMessageContent,
  getMessageAlignment,
  getPreviousUserMessage,
  isErrorMessage,
} from '../../lib'
import type {
  Message as MessageType,
  PlaygroundMessageLayoutMode,
} from '../../types'
import { MessageActions } from '../message/message-actions'
import { MessageErrorActions } from '../message/message-error-actions'
import { PlaygroundMessageContent } from '../message/playground-message-content'
import { PlaygroundMessageEditor } from '../message/playground-message-editor'
import { PlaygroundEmptyState } from './playground-empty-state'

const HISTORY_PAGE_SIZE = 24

type PendingAction = {
  kind: 'edit' | 'regenerate' | 'submit'
  message: MessageType
}

interface PlaygroundChatProps {
  messages: MessageType[]
  onCopyMessage?: (message: MessageType) => void
  onRegenerateMessage?: (message: MessageType) => void
  onEditMessage?: (message: MessageType) => void
  onDeleteMessage?: (message: MessageType) => void
  onSelectPrompt?: (prompt: string) => void
  isGenerating?: boolean
  isLoadingMessages?: boolean
  editingKey?: string | null
  onSaveEdit?: (newContent: string) => void
  onCancelEdit?: (open: boolean) => void
  onSaveEditAndSubmit?: (newContent: string) => void
  messageLayoutMode?: PlaygroundMessageLayoutMode
}

export function PlaygroundChat({
  messages,
  onCopyMessage,
  onRegenerateMessage,
  onEditMessage,
  onDeleteMessage,
  onSelectPrompt,
  isGenerating = false,
  isLoadingMessages = false,
  editingKey,
  onSaveEdit,
  onCancelEdit,
  onSaveEditAndSubmit,
  messageLayoutMode = 'alternating',
}: PlaygroundChatProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const originalText = getEditingMessageContent(messages, editingKey)
  const editText = draft && draft.key === editingKey ? draft.text : originalText
  const dirty = editText !== originalText
  const [sourceMessageKeys, setSourceMessageKeys] = useState<
    ReadonlySet<string>
  >(() => new Set())
  const conversation = useRef<StickToBottomContext>(null)
  const distanceFromBottom = useRef<number | null>(null)
  // Only visible messages can be removed. The hidden prefix stays the same
  // length even when the first message on a loaded page is deleted.
  const [historyStart, setHistoryStart] = useState<number>()
  if (messages.length === 0 && historyStart !== undefined) {
    setHistoryStart(undefined)
  }
  const editingIndex = editingKey
    ? messages.findIndex((m) => m.key === editingKey)
    : -1
  // Never unmount the active editor when a new reply arrives.
  const visibleMessageOffset = Math.min(
    Math.max(0, messages.length - HISTORY_PAGE_SIZE),
    historyStart ?? messages.length,
    editingIndex >= 0 ? editingIndex : messages.length
  )
  const visibleMessages = messages.slice(visibleMessageOffset)

  function handleToggleMessageSource(message: MessageType): void {
    setSourceMessageKeys((currentKeys) => {
      const nextKeys = new Set(currentKeys)

      if (nextKeys.has(message.key)) {
        nextKeys.delete(message.key)
      } else {
        nextKeys.add(message.key)
      }

      return nextKeys
    })
  }

  useLayoutEffect(() => {
    const scroll = conversation.current?.scrollRef.current
    if (scroll && distanceFromBottom.current !== null) {
      scroll.scrollTop = scroll.scrollHeight - distanceFromBottom.current
      distanceFromBottom.current = null
    }
  }, [historyStart])

  function runAction(action: PendingAction) {
    if (isGenerating) return
    setPending(null)
    const { message, kind } = action
    if (kind === 'regenerate') {
      if (editingIndex >= messages.indexOf(message)) {
        setDraft(null)
        onCancelEdit?.(false)
      }
      onRegenerateMessage?.(message)
      return
    }
    setDraft(null)
    if (kind === 'edit') onEditMessage?.(message)
    else onSaveEditAndSubmit?.(editText)
  }

  function requestAction(kind: PendingAction['kind'], message: MessageType) {
    const confirm =
      kind === 'edit' ? dirty : message.key !== messages.at(-1)?.key
    if (confirm) setPending({ kind, message })
    else runAction({ kind, message })
  }

  const switchEdit = pending?.kind === 'edit'
  let confirmation = t(
    'This will remove all following messages in this conversation. Continue?'
  )
  if (switchEdit) {
    confirmation = t(
      'You have unsaved changes. Are you sure you want to leave?'
    )
  } else if (
    pending?.kind === 'regenerate' &&
    dirty &&
    editingIndex >= messages.indexOf(pending.message)
  ) {
    confirmation = t(
      'The unsaved edit will be discarded and all following messages will be removed. Continue?'
    )
  }

  // The welcome panel must open at the top. Only a conversation should follow new messages.
  if (!isLoadingMessages && !visibleMessages.length && onSelectPrompt) {
    return <PlaygroundEmptyState onSelectPrompt={onSelectPrompt} />
  }

  let chatContent = visibleMessages.map((message, visibleMessageIndex) => {
    const messageIndex = visibleMessageOffset + visibleMessageIndex
    const { alwaysShowActions, content, isEditing } = getChatMessageRenderState(
      messages,
      message,
      messageIndex,
      editingKey
    )
    const isError = isErrorMessage(message)
    const previousUserMessage = isError
      ? getPreviousUserMessage(messages, messageIndex)
      : null
    const alignment = getMessageAlignment(message, messageLayoutMode)
    const isSourceVisible = sourceMessageKeys.has(message.key)

    return (
      <Message
        className='group flex-row-reverse py-2.5'
        from={message.from}
        key={message.key}
      >
        <div className='w-full min-w-0 flex-1 basis-full'>
          {isEditing ? (
            <PlaygroundMessageEditor
              editText={editText}
              message={message}
              disabled={isGenerating}
              onCancelEdit={() => {
                setDraft(null)
                onCancelEdit?.(false)
              }}
              onEditTextChange={(text) => setDraft({ key: message.key, text })}
              onSaveEdit={(text) => {
                setDraft(null)
                onSaveEdit?.(text)
              }}
              onSaveEditAndSubmit={() => requestAction('submit', message)}
              originalText={originalText}
            />
          ) : (
            <PlaygroundMessageContent
              alignment={alignment}
              actions={
                <MessageActions
                  message={message}
                  onCopy={onCopyMessage}
                  onRegenerate={
                    onRegenerateMessage &&
                    ((item) => requestAction('regenerate', item))
                  }
                  onToggleSource={handleToggleMessageSource}
                  onEdit={
                    onEditMessage && ((item) => requestAction('edit', item))
                  }
                  onDelete={onDeleteMessage}
                  isSourceVisible={isSourceVisible}
                  isGenerating={isGenerating}
                  alwaysVisible={alwaysShowActions}
                  className='mt-1.5'
                />
              }
              isSourceVisible={isSourceVisible}
              message={message}
              errorActions={
                isError ? (
                  <MessageErrorActions
                    disabled={isGenerating}
                    onRetry={
                      onRegenerateMessage
                        ? () => requestAction('regenerate', message)
                        : undefined
                    }
                    onEditPrompt={
                      onEditMessage && previousUserMessage
                        ? () => requestAction('edit', previousUserMessage)
                        : undefined
                    }
                    onDelete={
                      onDeleteMessage
                        ? () => onDeleteMessage(message)
                        : undefined
                    }
                  />
                ) : undefined
              }
              versionContent={content}
            />
          )}
        </div>
      </Message>
    )
  })

  if (isLoadingMessages) {
    chatContent = [
      <div
        className='text-muted-foreground flex flex-1 items-center justify-center gap-2 text-sm'
        key='loading'
      >
        <Loader />
        <span>{t('Loading conversation...')}</span>
      </div>,
    ]
  }

  return (
    <Conversation contextRef={conversation}>
      {/* Remove outer padding; apply padding to inner centered container to align with input */}
      <ConversationContent
        scrollClassName='overflow-y-auto overscroll-contain [@media(max-height:32rem)]:overscroll-auto'
        className='flex min-h-full flex-col p-0'
      >
        <div className='mx-auto flex w-full max-w-4xl flex-1 flex-col p-3 md:p-4 [@media(max-height:32rem)]:py-1'>
          {visibleMessageOffset > 0 && !isLoadingMessages && (
            <Button
              type='button'
              variant='outline'
              className='my-2 self-center'
              onClick={() => {
                const scroll = conversation.current?.scrollRef.current
                conversation.current?.stopScroll()
                if (scroll) {
                  distanceFromBottom.current =
                    scroll.scrollHeight - scroll.scrollTop
                }
                setHistoryStart(
                  Math.max(0, visibleMessageOffset - HISTORY_PAGE_SIZE)
                )
              }}
            >
              {t('Load earlier messages')}
            </Button>
          )}
          {chatContent}
        </div>
      </ConversationContent>
      <ConversationScrollButton />
      {pending && (
        <ConfirmDialog
          open
          destructive
          title={
            switchEdit ? t('Unsaved changes') : t('Replace later messages?')
          }
          desc={confirmation}
          disabled={isGenerating}
          confirmText={switchEdit ? t('Leave') : t('Continue')}
          cancelBtnText={switchEdit ? t('Stay') : t('Cancel')}
          onOpenChange={(open) => {
            if (!open) setPending(null)
          }}
          handleConfirm={() => runAction(pending)}
        />
      )}
    </Conversation>
  )
}
