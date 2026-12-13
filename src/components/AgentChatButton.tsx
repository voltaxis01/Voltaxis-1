import { MessageSquare } from 'lucide-react';
import type { AccessoryItem, VehicleModel } from '../../shared/types';
import { getAgentForVehicle } from '../../shared/vehicleAgents';
import { usePlatform } from '../context/PlatformContext';

interface AgentChatButtonProps {
  vehicle?: VehicleModel;
  accessory?: AccessoryItem;
  variant?: 'icon' | 'compact' | 'full';
  className?: string;
}

export function AgentChatButton({ vehicle, accessory, variant = 'compact', className = '' }: AgentChatButtonProps) {
  const { openAgentChatForVehicle, openAgentChatForAccessory } = usePlatform();

  const targetKey = vehicle ? vehicle.slug : accessory ? accessory.id : undefined;
  const targetLabel = vehicle ? vehicle.modelName : accessory ? accessory.name : 'VoltAxis';
  const agent = getAgentForVehicle(targetKey);

  function handleOpen(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (vehicle) {
      openAgentChatForVehicle(vehicle);
    } else if (accessory) {
      openAgentChatForAccessory(accessory);
    }
  }

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={handleOpen}
        title={`Discuter avec ${agent.name} (${agent.roleTitle})`}
        aria-label={`Discuter avec l’agent en charge de ${targetLabel}`}
        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-black/15 bg-white text-[#111111] hover:bg-[#111111] hover:text-white hover:border-[#111111] transition-colors shrink-0 ${className}`}
      >
        <MessageSquare className="w-4 h-4" />
        <span
          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
          aria-hidden="true"
        />
      </button>
    );
  }

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={handleOpen}
        className={`w-full py-2.5 px-4 border border-black/20 bg-white hover:bg-[#F4F4F4] text-[#111111] text-xs font-semibold rounded-md inline-flex items-center justify-center gap-2 transition-colors ${className}`}
      >
        <span className="relative inline-flex">
          <MessageSquare className="w-4 h-4 text-[#E82127]" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-white" />
        </span>
        <span>Discuter avec {agent.name} (Agent {targetLabel})</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleOpen}
      title={`Ouvrir le chat avec ${agent.name}`}
      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-black/15 bg-white text-[#111111] hover:bg-[#111111] hover:text-white transition-colors whitespace-nowrap ${className}`}
    >
      <span className="relative inline-flex">
        <MessageSquare className="w-3.5 h-3.5 text-[#E82127]" />
        <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500" />
      </span>
      <span>Agent</span>
    </button>
  );
}
