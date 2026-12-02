import { useCallback } from 'react'
import { useLocalStorage } from './useLocalStorage'
import type { BasketItem } from '../types/product'
import { taProduktSkisse } from '../utils/produktSkisse'

export function useBasket() {
  const [items, setItems] = useLocalStorage<BasketItem[]>('minio_basket', [])
  const [notes, setNotes] = useLocalStorage<string>('minio_basket_notes', '')

  const addItem = useCallback((item: Omit<BasketItem, 'id' | 'quantity'>, quantity = 1) => {
    // Bilde av 3D-modellen på siden, så admin ser hva kunden faktisk tegnet.
    const skisse = item.skisse ?? taProduktSkisse()
    setItems(prev => [...prev, { ...item, ...(skisse ? { skisse } : {}), id: Date.now(), quantity: Math.max(1, quantity) }])
  }, [setItems])

  const removeItem = useCallback((itemId: number) => {
    setItems(prev => prev.filter(item => item.id !== itemId))
  }, [setItems])

  const updateQuantity = useCallback((itemId: number, quantity: number) => {
    if (quantity < 1) return
    setItems(prev => prev.map(item => item.id === itemId ? { ...item, quantity } : item))
  }, [setItems])

  const clearBasket = useCallback(() => {
    setItems([])
    setNotes('')
  }, [setItems, setNotes])

  const totalItems = items.length

  return { items, notes, setNotes, addItem, removeItem, updateQuantity, clearBasket, totalItems }
}
