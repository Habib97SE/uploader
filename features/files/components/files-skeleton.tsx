import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function FilesSkeleton() {
  return (
    <div className="flex flex-col gap-4 pr-10">
      <Card>
        <CardHeader className="gap-1">
          <CardTitle>On this day</CardTitle>
          <CardDescription>Looking for photos from this day.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="size-14 animate-pulse rounded-xl bg-primary/10"
              />
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} size="sm" className="gap-3 py-3">
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3 w-12 animate-pulse rounded bg-muted" />
                <div className="size-8 animate-pulse rounded-lg bg-primary/10" />
              </div>
              <div className="space-y-2">
                <div className="h-6 w-10 animate-pulse rounded bg-muted" />
                <div className="h-3 w-16 animate-pulse rounded bg-muted" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader className="gap-1">
          <CardTitle>Collections</CardTitle>
          <CardDescription>Loading collections.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="aspect-square animate-pulse rounded-xl bg-primary/10"
              />
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="gap-1">
          <CardTitle>Backed up files</CardTitle>
          <CardDescription>Loading files from your private storage.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <div className="size-14 animate-pulse rounded-xl bg-primary/10" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
