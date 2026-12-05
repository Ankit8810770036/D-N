import { useEffect } from 'react'

let lockCount = 0
let persistentLockCount = 0
let originalBodyOverflow = ''
let originalHtmlOverflow = ''

function applyLock() {
    if (lockCount + persistentLockCount === 0) {
        originalBodyOverflow = document.body.style.overflow || ''
        originalHtmlOverflow = document.documentElement.style.overflow || ''
        document.body.style.overflow = 'hidden'
        document.documentElement.style.overflow = 'hidden'
    }
}

function releaseLockIfEmpty() {
    if (lockCount + persistentLockCount === 0) {
        document.body.style.overflow = originalBodyOverflow
        document.documentElement.style.overflow = originalHtmlOverflow
        document.body.style.touchAction = ''
    }
}

/**
 * Custom hook to lock body and html scrolling when a modal, drawer, or overlay is open.
 * Uses reference counting so nested or multiple modals don't prematurely unlock or permanently lock the body.
 *
 * @param {boolean} isLocked - Whether scroll should be locked
 * @param {boolean} persistent - If true, survives route-change resets (e.g. layout-level ChatBot)
 */
export function useBodyScrollLock(isLocked = false, persistent = false) {
    useEffect(() => {
        if (!isLocked) return

        applyLock()
        if (persistent) {
            persistentLockCount++
        } else {
            lockCount++
        }

        return () => {
            if (persistent) {
                persistentLockCount = Math.max(0, persistentLockCount - 1)
            } else {
                lockCount = Math.max(0, lockCount - 1)
            }
            releaseLockIfEmpty()
        }
    }, [isLocked, persistent])
}

/**
 * Force reset page-level scroll locks on route change while preserving persistent layout locks (like an open ChatBot).
 */
export function resetBodyScrollLock() {
    lockCount = 0
    if (persistentLockCount > 0) {
        document.body.style.overflow = 'hidden'
        document.documentElement.style.overflow = 'hidden'
    } else {
        document.body.style.overflow = ''
        document.documentElement.style.overflow = ''
        document.body.style.touchAction = ''
    }
}

export default useBodyScrollLock

