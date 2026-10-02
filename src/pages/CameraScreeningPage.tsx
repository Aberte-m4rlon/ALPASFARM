import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CameraFirstHealthModal } from '../components/domain/health/CameraFirstHealthModal';
import { useFarmData } from '../lib/useFarmData';
import { useAuth } from '../lib/auth';

export function CameraScreeningPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const animalId = searchParams.get('animalId') || undefined;
  const farmData = useFarmData();
  const { user } = useAuth();

  const handleClose = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/health');
  };

  return (
    <CameraFirstHealthModal
      open
      onClose={handleClose}
      farmAnimals={farmData.animals}
      currentUserId={user?.id}
      preselectedAnimalId={animalId}
      onSuccess={() => farmData.refresh()}
    />
  );
}

export default CameraScreeningPage;