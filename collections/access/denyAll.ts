import type { Access, FieldAccess } from 'payload'

export const denyAll: Access = () => false

export const denyAllField: FieldAccess = () => false
