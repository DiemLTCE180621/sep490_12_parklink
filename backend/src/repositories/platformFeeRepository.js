const prisma = require('../config/prisma');

class PlatformFeeRepository {
 
  async findAll() {
    return await prisma.platform_Fee.findMany({
      orderBy: {
        min_slots: 'asc'
      }
    });
  }

  async findActiveFees() {
    return await prisma.platform_Fee.findMany({
      where: {
        is_active: true
      },
      orderBy: {
        min_slots: 'asc'
      }
    });
  }

  async findById(id) {
    return await prisma.platform_Fee.findUnique({
      where: { id }
    });
  }

  async findByName(name) {
    return await prisma.platform_Fee.findFirst({
      where: {
        name: {
          equals: name,
          mode: 'insensitive' // Tìm kiếm không phân biệt chữ hoa thường
        }
      }
    });
  }

  async findFeeBySlots(slots) {
    return await prisma.platform_Fee.findFirst({
      where: {
        is_active: true,
        min_slots: { lte: slots },
        OR: [
          { max_slots: { gte: slots } },
          { max_slots: null }
        ]
      },
      orderBy: {
        min_slots: 'desc'
      }
    });
  }

  async create(data) {
    return await prisma.platform_Fee.create({
      data
    });
  }

  async update(id, data) {
    return await prisma.platform_Fee.update({
      where: { id },
      data
    });
  }

  async updateStatus(id, isActive) {
    return await prisma.platform_Fee.update({
      where: { id },
      data: {
        is_active: isActive
      }
    });
  }
}

module.exports = new PlatformFeeRepository();
