'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export interface FilterConfig {
  memberName?: string;
  statuses?: string[];
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
}

export async function saveFilter(
  _adminId: number,
  name: string,
  filters: FilterConfig
) {
  try {
    const admin = await requireAdmin();
    const existing = await prisma.savedFilter.findFirst({
      where: {
        adminId: admin.id,
        name
      }
    });

    if (existing) {
      await prisma.savedFilter.update({
        where: { id: existing.id },
        data: {
          filters: JSON.stringify(filters)
        }
      });

      return { success: true, message: 'Filter updated', id: existing.id };
    } else {
      const result = await prisma.savedFilter.create({
        data: {
          adminId: admin.id,
          name,
          filters: JSON.stringify(filters)
        }
      });

      return { success: true, message: 'Filter saved', id: result.id };
    }
  } catch (error) {
    console.error('[saveFilter] Error:', error);
    return { success: false, error: 'Failed to save filter' };
  }
}

export async function getFilterPresets(_adminId?: number) {
  try {
    const admin = await requireAdmin();
    const presets = await prisma.savedFilter.findMany({
      where: { adminId: admin.id },
      orderBy: { createdAt: 'desc' }
    });

    return {
      success: true,
      data: presets.map(p => ({
        id: p.id,
        name: p.name,
        filters: JSON.parse(p.filters) as FilterConfig,
        isDefault: p.isDefault,
        createdAt: p.createdAt
      }))
    };
  } catch (error) {
    console.error('[getFilterPresets] Error:', error);
    return { success: false, error: 'Failed to fetch filters', data: [] };
  }
}

export async function getFilter(filterId: number) {
  try {
    const admin = await requireAdmin();
    const filter = await prisma.savedFilter.findFirst({
      where: { id: filterId, adminId: admin.id }
    });

    if (!filter) {
      return { success: false, error: 'Filter not found' };
    }

    return {
      success: true,
      data: {
        id: filter.id,
        name: filter.name,
        filters: JSON.parse(filter.filters) as FilterConfig,
        isDefault: filter.isDefault,
        createdAt: filter.createdAt
      }
    };
  } catch (error) {
    console.error('[getFilter] Error:', error);
    return { success: false, error: 'Failed to fetch filter' };
  }
}

export async function deleteFilter(filterId: number) {
  try {
    const admin = await requireAdmin();
    await prisma.savedFilter.deleteMany({
      where: { id: filterId, adminId: admin.id }
    });

    return { success: true, message: 'Filter deleted' };
  } catch (error) {
    console.error('[deleteFilter] Error:', error);
    return { success: false, error: 'Failed to delete filter' };
  }
}

export async function setDefaultFilter(_adminId: number, filterId: number) {
  try {
    const admin = await requireAdmin();
    await prisma.$transaction([
      prisma.savedFilter.updateMany({
        where: { adminId: admin.id, isDefault: true },
        data: { isDefault: false }
      }),
      prisma.savedFilter.updateMany({
        where: { id: filterId, adminId: admin.id },
        data: { isDefault: true }
      })
    ]);

    return { success: true, message: 'Default filter updated' };
  } catch (error) {
    console.error('[setDefaultFilter] Error:', error);
    return { success: false, error: 'Failed to set default filter' };
  }
}
