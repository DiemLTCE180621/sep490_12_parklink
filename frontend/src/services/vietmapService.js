//service for Vietmap API

const VIETMAP_API_KEY = process.env.REACT_APP_VIETMAP_API_KEY;

//address suggestion
export const searchPlaces = async (text) => {
  if (!VIETMAP_API_KEY || !text?.trim()) return [];
  try {
    const url = `https://maps.vietmap.vn/api/search/v3?apikey=${encodeURIComponent(VIETMAP_API_KEY)}&text=${encodeURIComponent(text.trim())}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Lỗi Vietmap Search: ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : data?.data || [];
  } catch (error) {
    console.error('Lỗi gọi API tìm kiếm Vietmap:', error);
    return [];
  }
};

//get place information details by ref_id
export const getPlaceDetail = async (refId) => {
  if (!VIETMAP_API_KEY || !refId) return null;
  try {
    const url = `https://maps.vietmap.vn/api/place/v3?apikey=${encodeURIComponent(VIETMAP_API_KEY)}&refid=${encodeURIComponent(refId)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Lỗi Vietmap Place: ${res.status}`);
    const data = await res.json();
    return data || null;
  } catch (error) {
    console.error('Lỗi lấy chi tiết địa điểm Vietmap:', error);
    return null;
  }
};

//search for [lat, lng] coordinates from a keyword or address suggestion
export const resolveAddressCoordinates = async (query, suggestion = null) => {
  if (!VIETMAP_API_KEY) return null;

  try {
    let coordinates = suggestion;

    //get coordination place detail by ref_id 
    if ((!coordinates?.lat || !coordinates?.lng) && coordinates?.ref_id) {
      coordinates = await getPlaceDetail(coordinates.ref_id);
    }

    //if no coordination available
    if ((!coordinates?.lat || !coordinates?.lng) && query?.trim()) {
      const results = await searchPlaces(query);
      const firstResult = results[0];
      if (firstResult?.lat && firstResult?.lng) {
        coordinates = firstResult;
      } else if (firstResult?.ref_id) {
        coordinates = await getPlaceDetail(firstResult.ref_id);
      }
    }

    if (coordinates?.lat && coordinates?.lng) {
      const lat = Number(coordinates.lat);
      const lng = Number(coordinates.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return [lat, lng];
      }
    }
  } catch (error) {
    console.error('Lỗi phân giải tọa độ địa chỉ Vietmap:', error);
  }

  return null;
};

//convert coordinates [lat, lng] into a real address name
export const reverseGeocode = async (lat, lng) => {
  if (!VIETMAP_API_KEY || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    return null;
  }

  try {
    const url = `https://maps.vietmap.vn/api/reverse/v4?apikey=${encodeURIComponent(VIETMAP_API_KEY)}&lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`Vietmap reverse geocoding trả về status: ${res.status}`);
      return null;
    }

    const data = await res.json();
    const results = Array.isArray(data) ? data : data?.data || (data ? [data] : []);
    const item = results[0];

    if (!item) return null;

    //give priority to the full display string first, then to name + address, or just address
    const fullDisplay = item.display?.trim();
    if (fullDisplay) return fullDisplay;

    const name = item.name?.trim();
    const address = item.address?.trim();
    if (name && address && !address.toLowerCase().includes(name.toLowerCase())) {
      return `${name}, ${address}`;
    }

    return address || name || null;
  } catch (error) {
    console.error('Lỗi khi đảo ngược tọa độ sang địa chỉ (reverse geocoding):', error);
    return null;
  }
};

const vietmapService = {
  searchPlaces,
  getPlaceDetail,
  resolveAddressCoordinates,
  reverseGeocode,
};

export default vietmapService;
