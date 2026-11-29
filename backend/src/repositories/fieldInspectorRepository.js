const prisma = require('../config/prisma');

class FieldInspectorRepository {
  async findInspectorByEmail(email) {
    return await prisma.user.findUnique({
      where: { email },
      include: { role: true }
    });
  }

  async findInspectorById(id) {
    return await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        full_name: true,
        phone_number: true,
        address: true,
        status: true,
        requires_password_change: true,
        created_at: true,
        updated_at: true,
        role: true
      }
    });
  }

  async createInspector(userData) {
    return await prisma.user.create({
      data: userData,
      include: { role: true }
    });
  }

  async findInspectorsPaginated({ search, address, page = 1, limit = 10 }) {
    const where = {
      role: {
        name: 'FIELD_INSPECTOR'
      }
    };

    const andConditions = [];

    if (search) {
      andConditions.push({
        OR: [
          { full_name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone_number: { contains: search, mode: 'insensitive' } },
          { address: { contains: search, mode: 'insensitive' } }
        ]
      });
    }

    if (address) {
      const cleanAddr = address.trim();
      const removeAccents = (str) =>
        (str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D');

      const shortAddr = cleanAddr.replace(/^(Tỉnh|Thành phố|TP\.|Phường|Xã)\s+/i, '').trim();
      const unaccentAddr = removeAccents(cleanAddr);
      const unaccentShort = removeAccents(shortAddr);

      const addressConditions = [
        { address: { contains: cleanAddr, mode: 'insensitive' } }
      ];

      if (shortAddr && shortAddr !== cleanAddr) {
        addressConditions.push({ address: { contains: shortAddr, mode: 'insensitive' } });
      }
      if (unaccentAddr && unaccentAddr !== cleanAddr) {
        addressConditions.push({ address: { contains: unaccentAddr, mode: 'insensitive' } });
      }
      if (unaccentShort && unaccentShort !== shortAddr && unaccentShort !== unaccentAddr) {
        addressConditions.push({ address: { contains: unaccentShort, mode: 'insensitive' } });
      }

      andConditions.push({
        OR: addressConditions
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const skip = (page - 1) * limit;

    const [inspectors, totalCount] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          email: true,
          full_name: true,
          phone_number: true,
          address: true,
          status: true,
          requires_password_change: true,
          created_at: true,
          updated_at: true,
          role: true
        }
      }),
      prisma.user.count({ where })
    ]);

    return {
      users: inspectors,
      pagination: {
        totalItems: totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit) || 1,
        limit
      }
    };
  }

  async updateInspector(id, data) {
    return await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        full_name: true,
        phone_number: true,
        address: true,
        status: true,
        requires_password_change: true,
        created_at: true,
        updated_at: true,
        role: true
      }
    });
  }

  async findActiveInspectors() {
    return await prisma.user.findMany({
      where: {
        role: {
          name: 'FIELD_INSPECTOR'
        },
        status: 'ACTIVE'
      },
      orderBy: { full_name: 'asc' },
      select: {
        id: true,
        email: true,
        full_name: true,
        phone_number: true,
        address: true,
        status: true,
        role: true,
        _count: {
          select: {
            assigned_facilities: {
              where: {
                verification_status: 'PREPARING',
              },
            },
          },
        },
      }
    });
  }
}

module.exports = new FieldInspectorRepository();
