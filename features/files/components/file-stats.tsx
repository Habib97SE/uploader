import { HardDrive, ImageIcon, Images, VideoIcon } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { summarizeFiles } from "@/features/files/lib/display"
import { formatBytes } from "@/features/upload/lib/client"
import type { StoredFile } from "@/features/upload/server/b2"

type FileStatsProps = {
  files: StoredFile[]
}

export function FileStats({ files }: FileStatsProps) {
  const stats = summarizeFiles(files)
  const cards = [
    {
      label: "Files",
      value: String(stats.files),
      hint: "in storage",
      icon: Images,
    },
    {
      label: "Photos",
      value: String(stats.photos),
      hint: stats.photos === 1 ? "image" : "images",
      icon: ImageIcon,
    },
    {
      label: "Videos",
      value: String(stats.videos),
      hint: stats.videos === 1 ? "clip" : "clips",
      icon: VideoIcon,
    },
    {
      label: "Storage",
      value: formatBytes(stats.bytes),
      hint: "used in the bucket",
      icon: HardDrive,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label} size="sm" className="gap-3 py-3">
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                {card.label}
              </p>
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <card.icon className="size-4" />
              </span>
            </div>
            <div>
              <p className="font-heading text-xl font-semibold tracking-tight">
                {card.value}
              </p>
              <p className="text-xs text-muted-foreground">{card.hint}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
