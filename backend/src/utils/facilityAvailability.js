function getAvailableSlots(facility, activeContractsCount) {
  const unallocatedCapacity = Math.max(0, facility.capacity - activeContractsCount);
  return Math.max(0, Math.min(facility.available_slots ?? unallocatedCapacity, unallocatedCapacity));
}

module.exports = getAvailableSlots;
