import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, Popup, useMap, Circle, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search, MapPin, Navigation, CarFront, Star, Info, List, X,
  GitCompareArrows, CheckSquare, Square, Heart, ExternalLink, SlidersHorizontal
} from 'lucide-react';
import facilityService from '../../services/facilityService';
import { addFavorite, removeFavorite, getFavorites } from '../../services/favoriteService';
import { useAuth } from '../../context/AuthContext';
import vehicleTypeService from '../../services/vehicleTypeService';
import CompareModal from '../../components/modals/CompareModal';
import { facilityCarIcon } from '../../utils/mapIcons';
import { translateAmenityName, translateVehicleTypeName } from '../../utils/translations';
import Toast from '../../components/common/Toast';
import VietmapAddressAutocomplete from '../../components/common/VietmapAddressAutocomplete';
import vietmapService from '../../services/vietmapService';
import {
  openGoogleMapsDirections,
  SEA_MAP_BOUNDS,
  VIETNAM_SEA_MAP_OPTIONS,
} from '../../utils/mapUtils';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const userIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.0.0/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const searchedLocationIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.0.0/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const VIETMAP_TILE_KEY = process.env.REACT_APP_VIETMAP_TILE_KEY;
const DEFAULT_MAP_CENTER = [10.0299, 105.7706];
const DEFAULT_MAP_ZOOM = 13;

const getFacilityRating = (facility) => {
  if (facility.avg_rating !== null && facility.avg_rating !== undefined && Number.isFinite(Number(facility.avg_rating))) {
    return {
      average: Number(facility.avg_rating),
      count: Number(facility.total_reviews) || 0,
    };
  }

  const ratings = Array.isArray(facility.reviews)
    ? facility.reviews.map((review) => Number(review.rating)).filter(Number.isFinite)
    : [];

  return {
    average: ratings.length > 0
      ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
      : null,
    count: ratings.length,
  };
};

const MapViewport = ({ center, zoom, mobileTab }) => {
  const map = useMap();
  const appliedView = useRef(null);

  useEffect(() => {
    const container = map.getContainer();
    const syncViewport = () => {
      if (!container.clientWidth || !container.clientHeight) return;

      map.invalidateSize({ animate: false });
      if (appliedView.current?.center !== center || appliedView.current?.zoom !== zoom) {
        map.setView(center, zoom, { animate: false });
        appliedView.current = { center, zoom };
      }
    };

    syncViewport();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncViewport);
      return () => window.removeEventListener('resize', syncViewport);
    }
    const observer = new ResizeObserver(syncViewport);
    observer.observe(container);
    return () => observer.disconnect();
  }, [center, zoom, mobileTab, map]);

  return null;
};


const facilityPopupEvents = {
  add: ({ target: popup }) => {
    const content = popup.getElement()?.querySelector('.leaflet-popup-content');
    if (!content || typeof ResizeObserver === 'undefined') return;

    // React and the responsive styles can change the size after Leaflet's initial measurement.
    const observer = new ResizeObserver(() => {
      if (content.clientWidth && content.clientHeight) popup.update();
    });
    observer.observe(content);
    popup.once('remove', () => observer.disconnect());
  },
};

const SearchPage = () => {
  const { t, i18n } = useTranslation('facility');
  const tRef = useRef(t);
  tRef.current = t;
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, loading: authLoading } = useAuth();

  const [keyword, setKeyword] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [dbVehicleTypes, setDbVehicleTypes] = useState([]);

  useEffect(() => {
    vehicleTypeService.getActiveVehicleTypes()
      .then(res => {
        const list = res?.data || res || [];
        if (Array.isArray(list) && list.length > 0) {
          setDbVehicleTypes(list);
        }
      })
      .catch(() => { });
  }, []);

  const displayVehicleTypes = useMemo(() => {
    return dbVehicleTypes.map(vt => ({
      id: vt.type_code,
      label: translateVehicleTypeName(vt, i18n.language)
    }));
  }, [dbVehicleTypes, i18n.language]);
  const [radius, setRadius] = useState(3);
  const [appliedRadius, setAppliedRadius] = useState(3);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [userLocation, setUserLocation] = useState(null); 
  const [locationAccuracy, setLocationAccuracy] = useState(null); 
  const [searchedLocation, setSearchedLocation] = useState(null); 
  const [isFallbackLocation, setIsFallbackLocation] = useState(false);
  const [mapCenter, setMapCenter] = useState(DEFAULT_MAP_CENTER);
  const [mapZoom, setMapZoom] = useState(DEFAULT_MAP_ZOOM);
  const [mobileTab, setMobileTab] = useState('list');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [amenitiesList, setAmenitiesList] = useState([]);
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const hasFilters = Boolean(vehicleType || selectedAmenities.length || minPrice !== '' || maxPrice !== '' || radius !== 3);

  const [compareIds, setCompareIds] = useState([]);         
  const [isCompareOpen, setIsCompareOpen] = useState(false); 
  const [toastMsg, setToastMsg] = useState('');              
  const [toastType, setToastType] = useState('error');
  const [mapTileError, setMapTileError] = useState(false);
  const latestSearchRequest = useRef(0);
  const initialFacilitiesLoaded = useRef(false);

  const [favoriteIds, setFavoriteIds] = useState([]);

  useEffect(() => {
    if (isAuthenticated && user?.role?.name === 'CUSTOMER') {
      loadFavorites();
    } else if (!isAuthenticated) {
      setFavoriteIds([]);
    }
  }, [isAuthenticated, user?.id, user?.role?.name]);

  const loadFavorites = async () => {
    try {
      const favs = await getFavorites();
      setFavoriteIds(favs.map(f => Number(f.id ?? f.facility_id ?? f.facility?.id)).filter(Number.isFinite));
    } catch (err) {
      console.error('Lỗi khi tải danh sách bãi yêu thích:', err);
    }
  };

  const handleToggleFavorite = async (e, facilityId) => {
    e.stopPropagation();
    const normalizedFacilityId = Number(facilityId);
    if (!isAuthenticated || user?.role?.name !== 'CUSTOMER') {
      setToastMsg(t('search.toasts.loginCustomerToSave'));
      setToastType('error');
      return;
    }
    try {
      if (favoriteIds.includes(normalizedFacilityId)) {
        await removeFavorite(normalizedFacilityId);
        setFavoriteIds(prev => prev.filter(id => id !== normalizedFacilityId));
        setToastMsg(t('search.toasts.favoriteRemoved'));
      } else {
        await addFavorite(normalizedFacilityId);
        setFavoriteIds(prev => [...prev, normalizedFacilityId]);
        setToastMsg(t('search.toasts.favoriteAdded'));
      }
      setToastType('success');
    } catch (err) {
      setToastMsg(err.message || t('search.toasts.favoriteError'));
      setToastType('error');
    }
  };

  
  const handleToggleCompare = useCallback((e, facId) => {
    e.stopPropagation(); 
    const normalizedFacilityId = Number(facId);
    if (!Number.isInteger(normalizedFacilityId) || normalizedFacilityId <= 0) {
      setToastMsg(tRef.current('search.toasts.invalidCompareFacility'));
      setToastType('error');
      return;
    }

    setCompareIds(prev => {
      if (prev.includes(normalizedFacilityId)) {
        return prev.filter(id => id !== normalizedFacilityId);
      }
      if (prev.length >= 4) {
        setToastMsg(tRef.current('search.toasts.maxCompareLimit'));
        setToastType('error');
        return prev;
      }
      return [...prev, normalizedFacilityId];
    });
  }, []);

  
  const handleRemoveFromCompare = useCallback((facId) => {
    setCompareIds(prev => {
      const updated = prev.filter(id => id !== facId);
      if (updated.length < 2) setIsCompareOpen(false);
      return updated;
    });
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      return;
    }

    let fromHomepage = false;
    let initialKeyword = keyword;
    if (location.state) {
      if (location.state.keyword && location.state.keyword.trim()) {
        initialKeyword = location.state.keyword.trim();
        setKeyword(initialKeyword);
        fromHomepage = true;
      }
      if (location.state.vehicleType) {
        setVehicleType(location.state.vehicleType);
      }
      if (location.state.facilityError) {
        setToastMsg(location.state.facilityError);
        setToastType('error');
      }
    }
    fetchAmenities();
    if (!initialFacilitiesLoaded.current) {
      initialFacilitiesLoaded.current = true;
      if (fromHomepage) {
        setHasSearched(true);
        setAppliedRadius(Number(radius));
        fetchFacilities(null, null, initialKeyword);
      }
    }
  }, [authLoading, isAuthenticated, user?.id, user?.role?.name]);

  const fetchAmenities = async () => {
    try {
      const res = await facilityService.getAllAmenities();
      if (res.status === 'success') {
        setAmenitiesList(res.data);
      }
    } catch (err) {
      console.error('Lỗi khi lấy danh sách tiện ích', err);
    }
  };

  const fetchFacilities = async (
    currentLat = null,
    currentLng = null,
    searchKeyword = keyword,
    useUserLocation = true,
    overrideRadius = null
  ) => {
    const requestId = ++latestSearchRequest.current;
    const parsedMinPrice = minPrice === '' ? null : Number(minPrice);
    const parsedMaxPrice = maxPrice === '' ? null : Number(maxPrice);
    if (
      (parsedMinPrice !== null && (!Number.isFinite(parsedMinPrice) || parsedMinPrice < 0)) ||
      (parsedMaxPrice !== null && (!Number.isFinite(parsedMaxPrice) || parsedMaxPrice < 0))
    ) {
      setError(t('search.toasts.negativePrice'));
      setToastMsg(t('search.toasts.negativePrice'));
      setToastType('error');
      setLoading(false);
      return;
    }
    if (parsedMinPrice !== null && parsedMaxPrice !== null && parsedMinPrice > parsedMaxPrice) {
      setError(t('search.toasts.invalidPriceRange'));
      setToastMsg(t('search.toasts.invalidPriceRange'));
      setToastType('error');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const params = {
        keyword: searchKeyword,
        vehicle_type: vehicleType,
      };

      if (parsedMinPrice !== null) params.min_price = parsedMinPrice;
      if (parsedMaxPrice !== null) params.max_price = parsedMaxPrice;

      if (selectedAmenities.length > 0) {
        params.amenities = selectedAmenities.join(',');
      }

      const hasExplicitLocation = currentLat !== null && currentLng !== null;
      const lat = hasExplicitLocation
        ? currentLat
        : (useUserLocation && userLocation ? userLocation[0] : null);
      const lng = hasExplicitLocation
        ? currentLng
        : (useUserLocation && userLocation ? userLocation[1] : null);

      if (
        lat !== null &&
        lat !== undefined &&
        lng !== null &&
        lng !== undefined &&
        Number.isFinite(Number(lat)) &&
        Number.isFinite(Number(lng))
      ) {
        params.lat = lat;
        params.lng = lng;
        params.radius = overrideRadius !== null ? overrideRadius : radius;
      }

      const res = await facilityService.searchFacilities(params);
      if (res.status !== 'success') {
        throw new Error(res.message || t('search.toasts.fetchFailed'));
      }
      if (requestId === latestSearchRequest.current) {
        setFacilities(res.data.map((facility) => ({
          ...facility,
          ...(() => {
            const rating = getFacilityRating(facility);
            return { avg_rating: rating.average, total_reviews: rating.count };
          })(),
        })));
      }
    } catch (err) {
      if (requestId === latestSearchRequest.current) {
        setError(err.message || t('search.toasts.fetchRetry'));
      }
    } finally {
      if (requestId === latestSearchRequest.current) {
        setLoading(false);
      }
    }
  };

  const handleNavigateToDetail = (facilityId) => {
    const searchContext = {
      originCoords: searchedLocation || userLocation,
      originAddress: keyword
    };
    try {
      sessionStorage.setItem('parklink_last_search', JSON.stringify(searchContext));
    } catch (e) {
      console.error(e);
    }
    navigate(`/facility/${facilityId}`, { state: searchContext });
  };

  const normalizeSearchText = (text = '') =>
    String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/đ/g, 'd')
      .trim();

  const handleSearch = async (e) => {
    e?.preventDefault();
    const trimmedKeyword = keyword?.trim() || '';
    const searchOrigin = searchedLocation || userLocation;

    if (!trimmedKeyword && !searchOrigin && !hasFilters && !hasSearched) {
      setToastMsg(t('search.toasts.emptyKeyword'));
      setToastType('error');
      return;
    }

    setHasSearched(true);
    setAppliedRadius(Number(radius));
    setFiltersOpen(false);

    if (searchOrigin) {
      await fetchFacilities(searchOrigin[0], searchOrigin[1], '', false);
      return;
    }

    if (!trimmedKeyword) {
      await fetchFacilities(null, null, '', false);
      return;
    }

    try {
      const nameMatchRes = await facilityService.searchFacilities({ keyword: trimmedKeyword });
      const normalizedQuery = normalizeSearchText(trimmedKeyword);
      const matchedByName = (nameMatchRes?.data || []).filter((fac) =>
        normalizeSearchText(fac.name).includes(normalizedQuery)
      );

      if (matchedByName.length > 0) {
        setUserLocation(null);
        setSearchedLocation(null);
        setIsFallbackLocation(false);
        const firstWithCoords = matchedByName.find(
          (fac) => Number.isFinite(Number(fac.latitude)) && Number.isFinite(Number(fac.longitude))
        );
        if (firstWithCoords) {
          setMapCenter([Number(firstWithCoords.latitude), Number(firstWithCoords.longitude)]);
          setMapZoom(15);
        }
        await fetchFacilities(null, null, trimmedKeyword, false);
        return;
      }
    } catch (err) {
      console.error('Lỗi kiểm tra tìm kiếm theo tên cơ sở:', err);
    }

    const location = await resolveSearchLocation(trimmedKeyword);
    if (location) {
      await fetchFacilities(location[0], location[1], '', false);
    } else {
      await fetchFacilities(null, null, trimmedKeyword, false);
    }
  };

  const resolveSearchLocation = async (query, suggestion = null) => {
    try {
      const location = await vietmapService.resolveAddressCoordinates(query, suggestion);
      if (location) {
        setUserLocation(null);
        setIsFallbackLocation(false);
        setSearchedLocation(location);
        setMapCenter(location);
        setMapZoom(16);
        return location;
      }
    } catch (error) {
      console.error('Lỗi định vị địa điểm tìm kiếm trên bản đồ:', error);
    }
    return null;
  };

  const handleAddressSelect = async (suggestion, label) => {
    setKeyword(label);
    setHasSearched(true);
    setAppliedRadius(Number(radius));
    const coords = await resolveSearchLocation(label, suggestion);
    await fetchFacilities(coords?.[0], coords?.[1], coords ? '' : label, false);
  };

  const handleFacilitySelect = async (facility) => {
    setKeyword(facility.name);
    setUserLocation(null);
    setSearchedLocation(null);
    setIsFallbackLocation(false);
    setHasSearched(true);
    setAppliedRadius(Number(radius));

    if (facility.latitude && facility.longitude) {
      const loc = [Number(facility.latitude), Number(facility.longitude)];
      setMapCenter(loc);
      setMapZoom(16);
    }

    await fetchFacilities(null, null, facility.name, false);
  };

  const handleSearchedLocationDragEnd = async (e) => {
    const marker = e.target;
    if (!marker) return;
    const pos = marker.getLatLng();
    const newCoords = [pos.lat, pos.lng];
    setUserLocation(null);
    setSearchedLocation(newCoords);

    try {
      const resolvedAddress = await vietmapService.reverseGeocode(pos.lat, pos.lng);
      if (resolvedAddress && resolvedAddress.trim()) {
        setKeyword(resolvedAddress);
      }
    } catch (err) {
      console.error('Lỗi reverse geocoding khi kéo marker tìm kiếm:', err);
    }
  };

  
  const handleUserLocationDragEnd = async (e) => {
    const marker = e.target;
    if (!marker) return;
    const pos = marker.getLatLng();
    const newCoords = [pos.lat, pos.lng];
    setSearchedLocation(null);
    setUserLocation(newCoords);

    try {
      const resolvedAddress = await vietmapService.reverseGeocode(pos.lat, pos.lng);
      if (resolvedAddress && resolvedAddress.trim()) {
        setKeyword(resolvedAddress);
      }
    } catch (err) {
      console.error('Lỗi reverse geocoding khi kéo marker GPS:', err);
    }
  };

  
  const handleGetDirections = (fac) => {
    const facLat = Number(fac.latitude);
    const facLng = Number(fac.longitude);
    const destination = (Number.isFinite(facLat) && Number.isFinite(facLng))
      ? [facLat, facLng]
      : fac.address;

    if (!destination) {
      setToastMsg(t('search.toasts.noDirectionsCoords'));
      setToastType('error');
      return;
    }

    const origin = searchedLocation || userLocation;
    const opened = openGoogleMapsDirections({
      origin,
      destination,
      travelMode: 'driving',
    });
    setToastMsg(opened
      ? t('search.toasts.openingDirections', { name: fac.name })
      : t('search.toasts.popupBlocked'));
    setToastType(opened ? 'success' : 'error');
  };

  const toggleAmenity = (id) => {
    setSelectedAmenities(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    );
  };

  const handleLocationUnavailable = () => {
    setSearchedLocation(null);
    setUserLocation(DEFAULT_MAP_CENTER);
    setIsFallbackLocation(true);
    setLocationAccuracy(null);
    setMapCenter(DEFAULT_MAP_CENTER);
    setMapZoom(16);
    setToastMsg(t('search.toasts.geolocationFallback'));
    setToastType('error');
  };

  const handleLocateMe = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setSearchedLocation(null);
          setUserLocation([lat, lng]);
          setIsFallbackLocation(false);
          setLocationAccuracy(Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null);
          setMapCenter([lat, lng]);
          setMapZoom(14);

          let resolvedKeyword = t('search.toasts.currentLocationLabel');
          try {
            const addr = await vietmapService.reverseGeocode(lat, lng);
            if (addr) {
              resolvedKeyword = addr;
            }
          } catch (e) {
            console.error('Reverse geocode error:', e);
          }
          setKeyword(resolvedKeyword);
          setHasSearched(true);
          setAppliedRadius(Number(radius));
          await fetchFacilities(lat, lng, '', true);
          setToastMsg(t('search.toasts.locationFound'));
          setToastType('success');
        },
        handleLocationUnavailable
      );
    } else {
      handleLocationUnavailable();
    }
  };

  const clearKeyword = () => {
    setKeyword('');
    setSearchedLocation(null);
    setUserLocation(null);
    setLocationAccuracy(null);
    setIsFallbackLocation(false);
  };

  const focusFacilityOnMap = (facility) => {
    setMapCenter([Number(facility.latitude), Number(facility.longitude)]);
    setMapZoom(16);
    setMobileTab('map');
  };

  const clearFilters = () => {
    setVehicleType('');
    setRadius(3);
    setMinPrice('');
    setMaxPrice('');
    setSelectedAmenities([]);
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-gray-50 supports-[height:100dvh]:h-[calc(100dvh-4rem)] sm:h-[calc(100vh-5rem)] sm:supports-[height:100dvh]:h-[calc(100dvh-5rem)]">
      
      <Toast message={toastMsg} type={toastType} onClose={() => setToastMsg('')} />

      
      <CompareModal
        selectedIds={compareIds}
        isOpen={isCompareOpen}
        comparisonLocation={searchedLocation || userLocation}
        onClose={() => setIsCompareOpen(false)}
        onRemove={handleRemoveFromCompare}
      />
      
      <header className="relative z-30 shrink-0 border-b border-gray-200 bg-white px-3 py-2 shadow-sm sm:px-4 lg:py-3">
        <form onSubmit={handleSearch} className="mx-auto grid max-w-7xl min-w-0 gap-2 lg:grid-cols-[minmax(12rem,1fr)_auto_auto] lg:items-center">
          <div className="relative min-w-0 lg:col-start-1 lg:row-start-1">
            <VietmapAddressAutocomplete
              value={keyword}
              onChange={(value) => {
                setKeyword(value);
                setSearchedLocation(null);
                setUserLocation(null);
                setLocationAccuracy(null);
              }}
              onSelect={handleAddressSelect}
              onFacilitySelect={handleFacilitySelect}
              includeFacilities={true}
              placeholder={t('search.filters.keywordPlaceholder')}
              inputClassName="min-h-11 py-2.5 bg-gray-100 border border-transparent rounded-xl text-base lg:text-sm focus:bg-white focus:border-neighbor-600 focus:ring-2 focus:ring-neighbor-200 transition"
            />
            {keyword && (
              <button
                type="button"
                onClick={clearKeyword}
                aria-label={t('search.filters.clearKeyword')}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-gray-500 hover:text-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex min-w-0 gap-2 lg:col-start-3 lg:row-start-1">
            <button
              type="button"
              onClick={handleLocateMe}
              title={t('search.filters.locateMeTitle')}
              aria-label={t('search.filters.locateMeTitle')}
              className="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-neighbor-200 bg-neighbor-50 px-2 text-sm font-semibold text-neighbor-700 hover:bg-neighbor-100 sm:px-3"
            >
              <Navigation className="h-4 w-4 shrink-0" />
              <span className="lg:sr-only">{t('search.filters.nearMe')}</span>
            </button>
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="search-filters"
              onClick={() => setFiltersOpen(open => !open)}
              className={`flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-sm font-semibold sm:px-3 lg:hidden ${filtersOpen || hasFilters ? 'border-neighbor-300 bg-neighbor-50 text-neighbor-700' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              {t('search.filters.toggleFilters')}
            </button>
            <button
              type="submit"
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-neighbor-600 px-2 text-sm font-bold text-white hover:bg-neighbor-700 sm:px-3 lg:flex-none lg:px-4"
            >
              <Search className="h-4 w-4 shrink-0" />
              {t('search.filters.searchButton')}
            </button>
          </div>

          <div
            id="search-filters"
            className={`${filtersOpen ? 'block' : 'hidden'} min-w-0 max-h-[42vh] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 p-2 lg:contents`}
          >
            <div className="grid min-w-0 grid-cols-2 gap-2 lg:col-start-2 lg:row-start-1 lg:grid-cols-[6rem_6rem_minmax(0,9rem)_minmax(0,8rem)]">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={t('search.filters.minPricePlaceholder')}
                aria-label={t('search.filters.minPriceAria')}
                className="min-h-11 min-w-0 w-full rounded-xl border border-transparent bg-gray-100 px-3 text-base focus:border-neighbor-600 focus:bg-white lg:text-sm"
              />
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={t('search.filters.maxPricePlaceholder')}
                aria-label={t('search.filters.maxPriceAria')}
                className="min-h-11 min-w-0 w-full rounded-xl border border-transparent bg-gray-100 px-3 text-base focus:border-neighbor-600 focus:bg-white lg:text-sm"
              />
              <select
                aria-label={t('search.filters.vehicleTypeLabel')}
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="min-h-11 min-w-0 w-full rounded-xl border border-transparent bg-gray-100 px-2 text-base font-medium focus:border-neighbor-600 focus:bg-white lg:text-sm"
              >
                <option value="">{t('search.filters.allVehicleTypes')}</option>
                {displayVehicleTypes.map(vt => (
                  <option key={vt.id} value={vt.id}>{vt.label}</option>
                ))}
              </select>
              <select
                aria-label={t('search.filters.radiusLabel')}
                value={radius}
                onChange={(e) => {
                  const newRadius = Number(e.target.value);
                  setRadius(newRadius);
                  const origin = searchedLocation || userLocation;
                  if (hasSearched && origin && !filtersOpen) {
                    setAppliedRadius(newRadius);
                    fetchFacilities(origin[0], origin[1], '', false, newRadius);
                  }
                }}
                className="min-h-11 min-w-0 w-full rounded-xl border border-transparent bg-gray-100 px-2 text-base font-medium focus:border-neighbor-600 focus:bg-white lg:text-sm"
              >
                {[1, 3, 5, 10, 20].map(km => (
                  <option key={km} value={km}>{t('search.filters.radiusOption', { km })}</option>
                ))}
              </select>
            </div>

            <div className={`mt-2 flex flex-wrap items-center gap-2 lg:col-span-3 lg:row-start-2 lg:mt-0 ${hasSearched || hasFilters ? '' : 'lg:hidden'}`}>
              {amenitiesList.length > 0 && (
                <>
                  <span className="w-full text-xs font-semibold text-gray-600 lg:w-auto">{t('search.filters.amenitiesLabel')}</span>
                  {amenitiesList.map((amenity) => {
                    const isSelected = selectedAmenities.includes(amenity.id);
                    return (
                      <button
                        key={amenity.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleAmenity(amenity.id)}
                        className={`min-h-10 rounded-full border px-3 text-xs font-semibold transition lg:min-h-8 ${isSelected
                          ? 'border-neighbor-300 bg-neighbor-100 text-neighbor-800'
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
                      >
                        {translateAmenityName(amenity.name, i18n.language)}
                      </button>
                    );
                  })}
                </>
              )}
              <div className="flex w-full items-center justify-between gap-2 lg:ml-auto lg:w-auto">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasFilters}
                  className="min-h-11 rounded-lg px-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50 lg:min-h-8"
                >
                  {t('search.filters.clearFilters')}
                </button>
                <button type="submit" className="min-h-11 rounded-lg bg-neighbor-600 px-3 text-xs font-bold text-white hover:bg-neighbor-700 lg:min-h-8">
                  {t('search.filters.applyFilters')}
                </button>
              </div>
            </div>
          </div>
        </form>

        {locationAccuracy !== null && (
          <p className="mx-auto mt-1 max-w-7xl text-xs text-gray-500">
            {t('search.filters.gpsAccuracy', { meters: Math.round(locationAccuracy) })}
          </p>
        )}

        <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 lg:hidden" role="group" aria-label={t('search.results.viewMode')}>
          <button
            type="button"
            aria-pressed={mobileTab === 'list'}
            onClick={() => {
              setMobileTab('list');
              setFiltersOpen(false);
            }}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold ${mobileTab === 'list' ? 'bg-white text-neighbor-700 shadow-sm' : 'text-gray-600'}`}
          >
            <List className="h-4 w-4" />
            {t('search.results.listTab')}
          </button>
          <button
            type="button"
            aria-pressed={mobileTab === 'map'}
            onClick={() => {
              setMobileTab('map');
              setFiltersOpen(false);
            }}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold ${mobileTab === 'map' ? 'bg-white text-neighbor-700 shadow-sm' : 'text-gray-600'}`}
          >
            <MapPin className="h-4 w-4" />
            {t('search.results.mapTab')}
          </button>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className={`h-full min-h-0 min-w-0 w-full flex-col bg-gray-50 lg:flex lg:w-[min(44%,500px)] lg:border-r lg:border-gray-200 ${mobileTab === 'list' ? 'flex' : 'hidden'}`}>
          <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3 py-2 sm:px-4 lg:py-3">
            <h2 className="text-sm font-bold text-gray-900 lg:text-lg">
              {hasSearched ? (
                <>{t('search.results.foundCountPrefix')} <span className="text-neighbor-600">{facilities.length}</span> {t('search.results.foundCountSuffix')}</>
              ) : (
                <>{t('search.results.titleDefault')}</>
              )}
            </h2>
            <div className="hidden items-center gap-2 text-sm text-gray-500 lg:flex">
              <List className="w-4 h-4" /> {t('search.results.listView')}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
            {!hasSearched ? (
              <div className="text-center py-16 text-gray-500 flex flex-col items-center">
                <Search className="w-10 h-10 mb-3 text-gray-300" />
                <p className="font-semibold text-gray-700">{t('search.results.emptyInitialTitle')}</p>
                <p className="text-xs text-gray-400 mt-1 max-w-xs">
                  {t('search.results.emptyInitialDesc')}
                </p>
              </div>
            ) : loading ? (
              <div className="text-center py-10 text-gray-500">{t('search.results.searching')}</div>
            ) : error ? (
              <div className="text-center py-10 text-red-500">{error}</div>
            ) : facilities.length === 0 ? (
              <div className="text-center py-10 text-gray-500 flex flex-col items-center">
                <Info className="w-10 h-10 mb-3 text-gray-300" />
                <p>{t('search.results.noResultsTitle')}</p>
                <p className="text-sm mt-1">{t('search.results.noResultsHint')}</p>
              </div>
            ) : (
              facilities.map((fac) => {
                const isSelected = compareIds.includes(fac.id);
                const isOutOfSlots = fac.available_slots !== undefined && fac.available_slots !== null
                  ? Number(fac.available_slots) <= 0
                  : false;
                const hasCoordinates = fac.latitude != null && fac.longitude != null &&
                  Number.isFinite(Number(fac.latitude)) && Number.isFinite(Number(fac.longitude));
                return (
                  <div
                    key={fac.id}
                    className={`min-w-0 rounded-2xl border bg-white p-3 shadow-sm transition sm:p-4 lg:cursor-pointer ${isSelected
                      ? 'border-neighbor-400 shadow-neighbor-100 ring-2 ring-neighbor-300/50'
                      : 'border-gray-200 hover:shadow-md hover:border-neighbor-300'
                      }`}
                    onClick={() => {
                      if (hasCoordinates && window.matchMedia('(min-width: 1024px)').matches) focusFacilityOnMap(fac);
                    }}
                  >
                    <div className="flex gap-3 sm:gap-4">
                      
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-100 sm:h-24 sm:w-24">
                        {fac.images && fac.images.length > 0 ? (
                          <img src={fac.images[0].image_url} alt={fac.name} loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            <CarFront className="w-8 h-8" />
                          </div>
                        )}
                        {isOutOfSlots && (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-md tracking-wide">
                            {t('search.results.outOfSlots')}
                          </span>
                        )}
                      </div>

                      
                      <div className="relative flex min-w-0 flex-1 flex-col justify-between">
                        <button
                          type="button"
                          id={`compare-checkbox-${fac.id}`}
                          onClick={(e) => handleToggleCompare(e, fac.id)}
                          title={isSelected ? t('search.results.compareRemoveTitle') : t('search.results.compareAddTitle')}
                          aria-pressed={isSelected}
                          className={`order-last mt-2 flex min-h-10 items-center gap-1.5 self-start rounded-xl border px-2.5 text-xs font-semibold transition lg:absolute lg:-right-1 lg:-top-1 lg:mt-0 lg:min-h-8 ${isSelected
                            ? 'bg-neighbor-100 border-neighbor-300 text-neighbor-700'
                            : 'bg-white border-gray-200 text-gray-500 hover:border-neighbor-300 hover:text-neighbor-600'
                            }`}
                        >
                          {isSelected
                            ? <CheckSquare className="w-3.5 h-3.5" />
                            : <Square className="w-3.5 h-3.5" />
                          }
                          {t('search.results.compareLabel')}
                        </button>
                        <div className="min-w-0 lg:pr-24">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="line-clamp-2 break-words text-sm font-bold text-gray-900 sm:text-base">{fac.name}</h3>
                          </div>
                          <p className="mt-1 flex gap-1 text-xs text-gray-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="line-clamp-2 break-words">{fac.address}</span>
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1.5 bg-amber-50 text-amber-700 px-2 py-1 rounded-lg text-xs font-bold border border-amber-200 whitespace-nowrap shrink-0">
                              <Star className="w-3.5 h-3.5 fill-current" />
                              <span>{getFacilityRating(fac).average ?? t('search.results.noRating')}</span>
                              {getFacilityRating(fac).count > 0 && <span className="font-normal">({getFacilityRating(fac).count})</span>}
                            </div>
                            <div className={`text-xs font-bold px-2 py-1 rounded-lg border whitespace-nowrap shrink-0 ${isOutOfSlots
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-neighbor-50 text-neighbor-700 border-neighbor-200'
                              }`}>
                              {isOutOfSlots
                                ? t('search.results.slotsRemaining', { available: 0, total: fac.capacity || 0 })
                                : t('search.results.slotsRemaining', { available: fac.available_slots ?? fac.capacity, total: fac.capacity || 0 })}
                            </div>
                          </div>
                          {fac.distance !== null && fac.distance !== undefined && (
                            <div className="text-xs font-semibold text-neighbor-600 bg-neighbor-50 px-2 py-1 rounded-lg border border-neighbor-100 whitespace-nowrap shrink-0">
                              {t('search.results.distanceAway', { km: (fac.distance).toFixed(1) })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                      <div>
                        <div className="text-xs text-gray-500 uppercase font-semibold">{t('search.results.priceHeader')}</div>
                        <div className="text-base font-bold text-neighbor-600 lg:text-lg">
                          {fac.price_per_month ? fac.price_per_month.toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN') : '0'} {t('search.results.currencySuffix')} <span className="text-xs text-gray-400 font-normal">{t('search.results.perMonthSuffix')}</span>
                        </div>
                      </div>

                      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:w-auto">
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(e, fac.id)}
                          aria-label={favoriteIds.includes(Number(fac.id)) ? t('search.results.removeFavoriteLabel') : t('search.results.addFavoriteLabel')}
                          title={favoriteIds.includes(Number(fac.id)) ? t('search.results.removeFavoriteLabel') : t('search.results.addFavoriteLabel')}
                          aria-pressed={favoriteIds.includes(Number(fac.id))}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white transition-colors hover:border-rose-200 hover:bg-rose-50 lg:h-9 lg:w-9"
                        >
                          <Heart className={`w-4 h-4 ${favoriteIds.includes(Number(fac.id)) ? 'text-rose-500 fill-rose-500' : 'text-gray-400'}`} />
                        </button>
                        {hasCoordinates && (
                          <button
                            type="button"
                            onClick={() => focusFacilityOnMap(fac)}
                            aria-label={t('search.results.showFacilityOnMap', { name: fac.name })}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-gray-200 text-neighbor-700 hover:bg-neighbor-50 lg:hidden"
                          >
                            <MapPin className="h-4 w-4" />
                          </button>
                        )}
                        
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleGetDirections(fac);
                          }}
                          title={t('search.results.directionsTitle')}
                          className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-neighbor-200 bg-neighbor-50 px-2 text-center text-xs font-bold text-neighbor-700 transition hover:bg-neighbor-100 lg:min-h-9 lg:flex-none lg:px-3"
                        >
                          <Navigation className="w-3.5 h-3.5" /> {t('search.results.directions')}
                        </button>
                        
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleNavigateToDetail(fac.id); }}
                          className="min-h-11 flex-1 rounded-xl bg-gray-900 px-2 text-xs font-bold text-white transition hover:bg-gray-800 lg:min-h-9 lg:flex-none lg:px-4"
                        >
                          {t('search.results.details')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className={`relative z-0 h-full min-h-0 min-w-0 flex-1 lg:block ${mobileTab === 'map' ? 'block' : 'hidden'}`}>
          <div className="h-full w-full">
            <MapContainer
              center={mapCenter}
              zoom={mapZoom}
              minZoom={VIETNAM_SEA_MAP_OPTIONS.minZoom}
              maxZoom={VIETNAM_SEA_MAP_OPTIONS.maxZoom}
              maxBounds={VIETNAM_SEA_MAP_OPTIONS.maxBounds}
              maxBoundsViscosity={VIETNAM_SEA_MAP_OPTIONS.maxBoundsViscosity}
              className="w-full h-full"
              style={{ height: '100%', width: '100%' }}
              zoomControl={false}
            >
              <ZoomControl position="bottomright" />
              <MapViewport center={mapCenter} zoom={mapZoom} mobileTab={mobileTab} />
              <TileLayer
                attribution='&copy; Vietmap'
                url={`https://maps.vietmap.vn/api/tm/{z}/{x}/{y}.png?apikey=${VIETMAP_TILE_KEY}`}
                bounds={SEA_MAP_BOUNDS}
                noWrap
                keepBuffer={1}
                updateWhenIdle
                updateWhenZooming={false}
                eventHandlers={{
                  tileerror: () => {
                    setMapTileError(true);
                  },
                  tileload: () => setMapTileError(false),
                }}
              />
              {mapTileError && (
                <div className="pointer-events-none absolute inset-x-3 top-3 z-[400] mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-lg border border-red-200 bg-white/95 px-3 py-2 text-xs font-semibold text-red-700 shadow-lg">
                  {t('search.map.loadErrorBanner')}
                </div>
              )}

              {hasSearched && (searchedLocation || userLocation) && (
                <Circle
                  center={searchedLocation || userLocation}
                  radius={appliedRadius * 1000}
                  pathOptions={{
                    color: '#0d9488',
                    fillColor: '#0d9488',
                    fillOpacity: 0.04,
                    weight: 1.5,
                    dashArray: '6, 6'
                  }}
                />
              )}

              
              {searchedLocation && (
                <Marker
                  position={searchedLocation}
                  icon={searchedLocationIcon}
                  draggable={true}
                  eventHandlers={{
                    dragend: handleSearchedLocationDragEnd,
                  }}
                >
                  <Popup>
                    <div className="p-1">
                      <div className="font-bold text-red-600 text-xs flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {t('search.map.searchPointTitle')}
                      </div>
                      <p className="text-xs text-gray-700 mt-1">{keyword || t('search.map.selectedLocationFallback')}</p>
                      <p className="text-[10px] text-gray-400 mt-1 italic">
                        {t('search.map.dragHint')}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              )}

              
              {userLocation && (
                <Marker
                  position={userLocation}
                  icon={userIcon}
                  draggable={true}
                  eventHandlers={{
                    dragend: handleUserLocationDragEnd,
                  }}
                >
                  <Popup>
                    <div className="p-1">
                      <div className="font-bold text-neighbor-600 text-xs flex items-center gap-1">
                        <Navigation className="w-3.5 h-3.5" /> {t('search.map.currentLocationTitle')}
                      </div>
                      <p className="text-xs text-gray-700 mt-1">
                        {isFallbackLocation ? t('search.map.defaultFallbackLocation') : (keyword || t('search.map.yourLocationFallback'))}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-1 italic">
                        {t('search.map.dragHint')}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              )}

              
              {facilities.map(fac => {
                const latitude = Number(fac.latitude);
                const longitude = Number(fac.longitude);
                if (fac.latitude != null && fac.longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude)) {
                  const isOutOfSlots = fac.available_slots !== undefined && fac.available_slots !== null
                    ? Number(fac.available_slots) <= 0
                    : false;
                  const primaryImage = fac.images?.find(image => image.is_primary) || fac.images?.[0];
                  const facilityRating = getFacilityRating(fac).average;
                  const amenityNames = (fac.facility_amenities || [])
                    .map(item => translateAmenityName(item.amenity?.name || item.name, i18n.language))
                    .filter(Boolean)
                    .slice(0, 3);

                  return (
                    <Marker key={fac.id} position={[latitude, longitude]} icon={facilityCarIcon}>
                      <Popup minWidth={0} maxWidth={270} autoPanPadding={[12, 12]} eventHandlers={facilityPopupEvents} className="parklink-facility-popup">
                        <div className="flex max-h-[42vh] w-[min(270px,calc(100vw-4.5rem))] flex-col overflow-hidden rounded-xl bg-white text-gray-800 supports-[height:100dvh]:max-h-[42dvh] lg:max-h-none lg:supports-[height:100dvh]:max-h-none">
                          <div className="min-h-0 overflow-y-auto overscroll-contain">
                            <div className="relative h-14 overflow-hidden bg-gray-100 lg:h-28">
                              {primaryImage ? (
                                <img
                                  src={primaryImage.image_url}
                                  alt={fac.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-gray-400">
                                  <CarFront className="w-8 h-8" />
                                </div>
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-gray-950/75 via-transparent to-transparent" />
                              <div className="absolute left-2.5 bottom-2 flex items-center gap-1.5">
                                <span className="px-2 py-1 rounded-md bg-neighbor-600 text-white text-[10px] font-bold">
                                  {t('search.map.verifiedBadge')}
                                </span>
                                {isOutOfSlots && (
                                  <span className="px-2 py-1 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-sm">
                                    {t('search.results.outOfSlots')}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                    #{String(fac.id).padStart(4, '0')}
                                  </div>
                                  <h4 className="mt-0.5 text-sm font-bold leading-tight text-gray-900 line-clamp-2">
                                    {fac.name}
                                  </h4>
                                </div>
                                {facilityRating !== null && facilityRating !== undefined ? (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-1 text-[11px] font-bold text-amber-700">
                                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                    {facilityRating}
                                  </span>
                                ) : null}
                              </div>

                              <div className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-gray-500">
                                <MapPin className="mt-0.5 w-3.5 h-3.5 shrink-0 text-neighbor-600" />
                                <span className="line-clamp-2">{fac.address || t('search.map.addressNotUpdated')}</span>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2">
                                <div className="rounded-lg bg-neighbor-50 px-2 py-1.5">
                                  <div className="text-[10px] text-neighbor-700">{t('search.map.monthlyPriceLabel')}</div>
                                  <div className="mt-0.5 text-xs font-bold text-neighbor-800">
                                    {Number(fac.price_per_month || 0).toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN')} {t('search.results.currencySuffix')}
                                  </div>
                                </div>
                                <div className={`rounded-lg px-2 py-1.5 ${isOutOfSlots ? 'bg-rose-50 border border-rose-100' : 'bg-gray-50'}`}>
                                  <div className={`text-[10px] ${isOutOfSlots ? 'text-rose-600 font-semibold' : 'text-gray-500'}`}>{t('search.map.slotStatusLabel')}</div>
                                  <div className={`mt-0.5 text-xs font-bold ${isOutOfSlots ? 'text-rose-700' : 'text-gray-800'}`}>
                                    {isOutOfSlots ? t('search.results.slotsRemaining', { available: 0, total: fac.capacity || 0 }) : t('search.results.slotsRemaining', { available: fac.available_slots ?? fac.capacity, total: fac.capacity || 0 })}
                                  </div>
                                </div>
                              </div>

                              {amenityNames.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {amenityNames.map((amenity, index) => (
                                    <span key={`${amenity}-${index}`} className="rounded bg-gray-100 px-1.5 py-1 text-[10px] text-gray-600">
                                      {amenity}
                                    </span>
                                  ))}
                                </div>
                              )}

                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2 border-t border-gray-100 bg-white px-3 py-2">
                            <button
                              type="button"
                              onClick={() => handleNavigateToDetail(fac.id)}
                              className="min-h-11 flex-1 rounded-lg bg-gray-900 text-center text-xs font-bold text-white transition hover:bg-gray-800 lg:min-h-8"
                            >
                              {t('search.results.details')}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleGetDirections(fac);
                              }}
                              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-neighbor-600 text-xs font-bold text-white transition hover:bg-neighbor-700 lg:min-h-8"
                              title={t('search.results.directionsTitle')}
                            >
                              <Navigation className="w-3.5 h-3.5" /> {t('search.results.directions')}
                              <ExternalLink className="w-3 h-3 opacity-80" />
                            </button>
                          </div>
                        </div>
                      </Popup>
                    </Marker>
                  );
                }
                return null;
              })}
            </MapContainer>
          </div>

          {!mapTileError && hasSearched && (loading || error || facilities.length === 0) && (
            <p role="status" className="pointer-events-none absolute inset-x-3 top-3 z-[400] mx-auto w-fit rounded-xl bg-white px-3 py-2 text-sm text-gray-700 shadow">
              {loading ? t('search.results.searching') : error || t('search.results.noResultsTitle')}
            </p>
          )}
        </div>
      </main>

      {compareIds.length >= 2 && (
        <div
          id="floating-compare-bar"
          className="z-30 flex w-full shrink-0 items-center gap-2 border-t border-gray-700 bg-gray-900/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:fixed lg:bottom-6 lg:left-1/2 lg:z-[500] lg:w-max lg:max-w-xl lg:-translate-x-1/2 lg:gap-4 lg:rounded-2xl lg:border lg:px-5 lg:py-3 lg:shadow-2xl"
        >
          
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-neighbor-400/30 bg-neighbor-600/20 sm:flex">
              <GitCompareArrows className="w-3.5 h-3.5 text-neighbor-400" />
            </div>
            <div className="min-w-0">
              <p className="text-white font-bold text-xs">
                {t('search.compareBar.selectedCount')} <span className="text-neighbor-400">{compareIds.length}</span>{t('search.compareBar.selectedCountSuffix')}
              </p>
              <p className="hidden truncate text-xs text-gray-400 sm:block">
                {facilities
                  .filter(f => compareIds.includes(f.id))
                  .map(f => f.name)
                  .join(' · ')}
              </p>
            </div>
          </div>

          
          <button
            type="button"
            id="compare-bar-clear-btn"
            onClick={() => setCompareIds([])}
            title={t('search.compareBar.clearAllTitle')}
            aria-label={t('search.compareBar.clearAllTitle')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-700 hover:text-white lg:h-8 lg:w-8"
          >
            <X className="w-4 h-4" />
          </button>

          
          <button
            type="button"
            id="compare-bar-submit-btn"
            onClick={() => setIsCompareOpen(true)}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-neighbor-600 px-3 text-xs font-bold text-white transition hover:bg-neighbor-700 lg:min-h-9 lg:px-4 lg:text-sm"
          >
            <GitCompareArrows className="w-4 h-4" />
            {t('search.compareBar.compareButton', { count: compareIds.length })}
          </button>
        </div>
      )}
    </div>
  );
};

export default SearchPage;
