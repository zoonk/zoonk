require "digest"
require "spaceship"

# The App Store's pictures, in apps/apple/store-listing/<locale>/pictures. Apple keeps them in a library of its own, apart
# from any version. `upload` fills that library, and `place` puts pictures from it on the next version's page. Both run on
# their own (apps-pictures.yml), never as part of a submission. Between any two calls the page is one Apple accepts, so a
# release can go out at any moment, even after a run that stopped halfway.
class StorePictures
  API = Spaceship::ConnectAPI
  LISTING = File.expand_path("../../../apps/apple/store-listing", __dir__)
  SCREENSHOTS = "APP_SCREENSHOTS_AND_PREVIEWS"
  ARTWORK = "CREATIVE_ASSETS"
  UPLOADS_AT_ONCE = 6
  PROCESSING_LIMIT = 900

  # Where each file goes on the page. `group` is Apple's name for the device.
  SLOTS = [
    { files: "iphone/*.png", type: "APP_SCREENSHOT", group: "IPHONE_DYNAMIC_ISLAND_MEDIUM_PROFILE", category: SCREENSHOTS },
    { files: "ipad/*.png", type: "APP_SCREENSHOT", group: "IPAD_13_PROFILE", category: SCREENSHOTS },
    { files: "duo/*.png", type: "APP_SCREENSHOT", group: "IPHONE_DUO_PROFILE", category: SCREENSHOTS },
    { files: "header.png", type: "PRODUCT_PAGE_HEADER_ASSET", group: "DEFAULT_PROFILE", category: ARTWORK },
    { files: "search.png", type: "APP_STORE_SEARCH_RESULTS_ASSET", group: "DEFAULT_PROFILE", category: ARTWORK }
  ].freeze

  def initialize(app, listing: LISTING)
    @app = app
    @listing = listing
  end

  # Uploads what the library lacks and waits until Apple has processed each one. Running it again goes on from there.
  def upload
    library = API::AppAssetLibrary.get(app_id: @app.id)
    done = finished(library)
    missing = SLOTS.flat_map { |slot| paths("*", slot).map { |path| [path, slot[:category]] } }
                   .uniq { |path, _| hash(path) }
                   .reject { |path, _| done.key?(hash(path)) }

    puts("#{missing.size} pictures to upload, #{done.size} already at Apple.")
    pull(missing.map(&:first))

    queue = missing.each_with_object(Queue.new) { |item, waiting| waiting << item }.close
    failures = Queue.new

    Array.new(UPLOADS_AT_ONCE) do
      Thread.new do
        while (path, category = queue.pop)
          begin
            send_picture(library, path, category)
          rescue StandardError => error
            failures << "#{path.delete_prefix(@listing)}: #{error.message}"
          end
        end
      end
    end.each(&:join)

    raise "Apple didn't take these pictures. Run this again for them:\n#{Array.new(failures.size) { failures.pop }.join("\n")}" unless failures.empty?
  end

  # Puts the pictures on the version's page. `upload` ran first, so Apple has every one.
  def place(version)
    done = finished(API::AppAssetLibrary.get(app_id: @app.id))

    version.get_app_store_version_localizations.each do |localization|
      placed = placements(localization)

      # An unfinished picture makes Apple refuse the whole version, and Zoonk's page has no videos.
      dropped = placed.select { |item| item.placement_type == "APP_PREVIEW" || unfinished?(item) }
      dropped.each(&:delete!)
      SLOTS.each { |slot| fill(localization, slot, placed - dropped, done) }
    end
  end

  private

  def paths(locale, slot) = Dir.glob(File.join(@listing, locale, "pictures", slot[:files])).sort

  # Git LFS leaves a pointer that names the content, so placing a picture never downloads it.
  def hash(path)
    (@hashes ||= {})[path] ||= begin
      pointer = File.binread(path, 200)[/\Aversion https:\/\/git-lfs.*^oid sha256:(\h{64})/m, 1]
      (pointer || Digest::SHA256.file(path).hexdigest)[0, 10]
    end
  end

  # The hash a picture was uploaded with, at the end of its name.
  def name_hash(image) = image&.file_name.to_s[/-(\h{10})\.png\z/, 1]

  def finished?(image) = !image.nil? && (image.complete? || image.state == "COMPLETE")

  def unfinished?(placement)
    ["ASSET_PROCESSING", "FAILED"].include?(placement.state) || !finished?(placement.image)
  end

  def finished(library)
    images = API.client.tunes_request_client.get("v1/appAssetLibraries/#{library.id}/images", { limit: 200 })
    images.all_pages.flat_map(&:to_models).select { |image| finished?(image) }.to_h { |image| [name_hash(image), image.id] }.except(nil)
  end

  def placements(localization)
    API::AppAssetLibraryPlacement.all(
      app_store_version_localization_id: localization.id, includes: "image", limit: 200, sort: "placementGroupPosition"
    )
  end

  def pull(files)
    files.map { |path| path.delete_prefix("#{@listing}/") }.each_slice(50) do |some|
      next if some.empty?

      include = some.map { |path| "apps/apple/store-listing/#{path}" }.join(",")
      system("git", "lfs", "pull", "--include", include, "--exclude", "", chdir: @listing, exception: true)
    end
  end

  def send_picture(library, path, category)
    name = "#{File.basename(path, ".png")}-#{hash(path)}.png"

    Dir.mktmpdir do |folder|
      copy = File.join(folder, name)
      FileUtils.cp(path, copy)
      image = API::AppAssetLibraryImage.create(app_asset_library_id: library.id, path: copy, category: category, wait_for_processing: false)
      wait_for(image)
    end

    puts("Uploaded #{name}")
  end

  # fastlane's own wait doesn't know the COMPLETE state.
  def wait_for(image)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + PROCESSING_LIMIT

    until finished?(image)
      raise "#{image.state} #{image.state_details}" if image.error?
      raise "still #{image.state} after #{PROCESSING_LIMIT / 60} minutes" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline

      sleep(3)
      image = API::AppAssetLibraryImage.get(app_asset_library_image_id: image.id)
    end
  end

  def fill(localization, slot, placed, done)
    wanted = paths(localization.locale, slot).map { |path| hash(path) }
    here = placed.select { |item| item.placement_type == slot[:type] && item.placement_group == slot[:group] }
    return if wanted.empty? || here.map { |item| name_hash(item.image) } == wanted

    kept, old = here.partition { |item| wanted.include?(name_hash(item.image)) }
    ids = kept.to_h { |item| [name_hash(item.image), item.id] }

    # Apple takes ten per device, so one goes just before the next comes.
    (wanted - ids.keys).each { |key| ids[key] = swap(localization, slot, old.shift, done.fetch(key)) }
    old.each(&:delete!)

    order(localization, slot, wanted.map { |key| ids.fetch(key) }) if wanted.size > 1
  end

  def swap(localization, slot, old, image_id)
    old&.delete!
    put(localization, slot, image_id)
  rescue StandardError
    put(localization, slot, old.image.id) if old
    raise
  end

  def put(localization, slot, image_id)
    API::AppAssetLibraryPlacement.create(
      app_store_version_localization_id: localization.id, image_id: image_id,
      placement_type: slot[:type], placement_group: slot[:group]
    ).id
  end

  def order(localization, slot, ids)
    API.client.tunes_request_client.post("v1/appAssetLibraryPlacementOrderingRequests", {
      data: {
        type: "appAssetLibraryPlacementOrderingRequests",
        attributes: { placementGroup: slot[:group] },
        relationships: {
          orderedPlacements: { data: ids.map { |id| { type: "appAssetLibraryPlacements", id: id } } },
          appStoreVersionLocalization: { data: { type: "appStoreVersionLocalizations", id: localization.id } }
        }
      }
    })
  end
end
